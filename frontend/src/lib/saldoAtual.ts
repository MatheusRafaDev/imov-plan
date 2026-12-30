import type { Pessoa } from "@/context/PlanContext";
import type { BackendDetalheMensal, BackendEvolucaoMensalParticipante, BackendSimulacaoResult } from "@/types/simulacao";
import type { Aporte } from "@/lib/finance";
import { calcularEvolucaoDiariaDoMes } from "@/lib/finance";

export type DataBrasilia = {
  ano: number;
  mes: number;
  dia: number;
};

export type SaldoAtualInput = {
  result: BackendSimulacaoResult | null;
  pessoas?: Pessoa[];
  extras?: Aporte[];
  tipoInvestimento?: string;
  mesesConcluidos?: number[];
  hoje: DataBrasilia;
  diaAportePadrao?: number;
  diasDoAportePorMes?: Record<number, number>;
  valorJaGuardado?: number;
};

export type SaldoAtual = {
  saldoTotal: number;
  saldoPorPessoa: Record<string, number>;
};

export type SaldoPlanejadoInput = Omit<
  SaldoAtualInput,
  "mesesConcluidos" | "valorJaGuardado"
>;

function parseMes(dataReferencia?: string): { ano: number; mes: number } | null {
  const match = String(dataReferencia || "").match(/^(\d{4})-(\d{2})/);
  if (!match) return null;
  return { ano: Number(match[1]), mes: Number(match[2]) };
}

function findParticipante(
  participantes: BackendEvolucaoMensalParticipante[],
  pessoa: Pessoa,
  indice: number
) {
  return (
    participantes.find((p) => p.participanteId === pessoa.id) ??
    (pessoa.nome
      ? participantes.find((p) => p.nome?.trim().toLowerCase() === pessoa.nome.trim().toLowerCase())
      : undefined) ??
    (participantes.length === 1 && pessoa.id ? participantes[0] : undefined) ??
    participantes[indice]
  );
}

function normalizarPorPessoa(
  saldoPorPessoa: Record<string, number>,
  pessoas: Pessoa[],
  saldoTotal: number
) {
  if (pessoas.length === 0) return;
  const soma = pessoas.reduce((total, pessoa) => total + Number(saldoPorPessoa[pessoa.id] || 0), 0);
  if (soma <= 0) {
    if (saldoTotal > 0) {
      const parcela = saldoTotal / pessoas.length;
      pessoas.forEach((pessoa) => {
        saldoPorPessoa[pessoa.id] = parcela;
      });
    }
    return;
  }
  if (Math.abs(soma - saldoTotal) < 0.005) return;

  for (const pessoa of pessoas) {
    saldoPorPessoa[pessoa.id] = (Number(saldoPorPessoa[pessoa.id] || 0) / soma) * saldoTotal;
  }
}

export function calcularSaldoAtual({
  result,
  pessoas = [],
  extras = [],
  tipoInvestimento,
  mesesConcluidos = [],
  hoje,
  diaAportePadrao = 5,
  diasDoAportePorMes = {},
  valorJaGuardado,
}: SaldoAtualInput): SaldoAtual {
  if (!result) {
    const saldoPorPessoa: Record<string, number> = {};
    pessoas.forEach((pessoa) => {
      saldoPorPessoa[pessoa.id] = Number(pessoa.valorAtual ?? pessoa.valorInicial ?? 0);
    });
    if (pessoas.length === 1 && saldoPorPessoa[pessoas[0].id] === 0 && Number(valorJaGuardado || 0) > 0) {
      saldoPorPessoa[pessoas[0].id] = Number(valorJaGuardado);
    }
    const saldoTotal = Math.max(
      Number(valorJaGuardado || 0),
      pessoas.reduce((total, pessoa) => total + Number(saldoPorPessoa[pessoa.id] || 0), 0)
    );
    normalizarPorPessoa(saldoPorPessoa, pessoas, saldoTotal);
    return { saldoTotal, saldoPorPessoa };
  }

  const pessoasEfetivas: Pessoa[] =
    pessoas.length > 0
      ? pessoas
      : (result.participantesSnapshot || []).map((p) => ({
          id: p.participanteId,
          nome: p.nome,
          renda_mensal: 0,
          renda_complementar: 0,
          gastos_mensais: 0,
          aporte_mensal: Number(p.aporteMensal || 0),
          valorInicial: Number(p.valorInicial || 0),
          diaAporte: p.diaAporte,
        }));

  const saldoPorPessoa: Record<string, number> = {};
  pessoasEfetivas.forEach((pessoa) => {
    saldoPorPessoa[pessoa.id] = Number(pessoa.valorAtual ?? pessoa.valorInicial ?? 0);
  });

  if (
    pessoasEfetivas.length === 1 &&
    saldoPorPessoa[pessoasEfetivas[0].id] === 0 &&
    Number(result.valorJaGuardado || 0) > 0
  ) {
    saldoPorPessoa[pessoasEfetivas[0].id] = Number(result.valorJaGuardado);
  }

  let saldoTotal = Number(result.valorJaGuardado || 0);
  const somaPessoas = pessoasEfetivas.reduce(
    (total, pessoa) => total + Number(saldoPorPessoa[pessoa.id] || 0),
    0
  );
  if (somaPessoas > 0) saldoTotal = Math.max(saldoTotal, somaPessoas);

  const mesesEvolucao = (result.detalhesMensais || []).filter((row) => row.mes > 0);
  let rowMesAtual: BackendDetalheMensal | undefined;
  let isMesCivilAtual = false;
  let aposUltimoMes = false;

  if (mesesEvolucao.length > 0) {
    rowMesAtual = mesesEvolucao.find((row) => {
      const mes = parseMes(row.dataReferencia);
      return mes?.ano === hoje.ano && mes.mes === hoje.mes;
    });
    isMesCivilAtual = Boolean(rowMesAtual);

    if (!rowMesAtual) {
      const primeiroMes = parseMes(mesesEvolucao[0]?.dataReferencia);
      const antesDoInicio =
        !!primeiroMes &&
        (hoje.ano < primeiroMes.ano || (hoje.ano === primeiroMes.ano && hoje.mes < primeiroMes.mes));

      const ultimoMes = parseMes(mesesEvolucao[mesesEvolucao.length - 1]?.dataReferencia);
      aposUltimoMes =
        !!ultimoMes &&
        (hoje.ano > ultimoMes.ano || (hoje.ano === ultimoMes.ano && hoje.mes > ultimoMes.mes));

      if (!antesDoInicio) {
        if (aposUltimoMes) {
          rowMesAtual = mesesEvolucao[mesesEvolucao.length - 1];
        } else if (mesesConcluidos.length === 0) {
          rowMesAtual = mesesEvolucao[0];
        } else {
          const proximoMes = Math.max(...mesesConcluidos) + 1;
          rowMesAtual =
            mesesEvolucao.find((row) => row.mes === proximoMes) ??
            mesesEvolucao[mesesEvolucao.length - 1];
        }
      }
    }
  }

  if (aposUltimoMes && rowMesAtual) {
    saldoTotal = Number(rowMesAtual.totalAcumulado ?? saldoTotal);
    for (const [indice, pessoa] of pessoasEfetivas.entries()) {
      const participante = findParticipante(rowMesAtual.participantes || [], pessoa, indice);
      if (participante) saldoPorPessoa[pessoa.id] = Number(participante.saldo || 0);
    }
  } else if (rowMesAtual) {
    const prevRow = (result.detalhesMensais || []).find((row) => row.mes === rowMesAtual!.mes - 1);
    const saldoInicialMes =
      prevRow?.totalAcumulado !== undefined && prevRow?.totalAcumulado !== null
        ? Number(prevRow.totalAcumulado)
        : Number(result.valorJaGuardado || somaPessoas || 0);

    const saldosIniciaisPorPessoa: Record<string, number> = {};
    for (const [indice, pessoa] of pessoasEfetivas.entries()) {
      const participante = findParticipante(prevRow?.participantes || [], pessoa, indice);
      saldosIniciaisPorPessoa[pessoa.id] =
        participante?.saldo !== undefined
          ? Number(participante.saldo)
          : Number(pessoa.valorInicial ?? pessoa.valorAtual ?? 0);
    }

    const rowMes = parseMes(rowMesAtual.dataReferencia);
    const rowExtras = extras.filter((extra) => {
      const match = String(extra.data || "").match(/^(\d{4})-(\d{2})/);
      return (
        !!rowMes &&
        !!match &&
        Number(match[1]) === rowMes.ano &&
        Number(match[2]) === rowMes.mes
      );
    });
    if (rowExtras.length === 0 && rowMes) {
      const data = `${rowMes.ano}-${String(rowMes.mes).padStart(2, "0")}-01`;
      if (Number(rowMesAtual.aportesExtras || 0) > 0) {
        rowExtras.push({
          data,
          valor: Number(rowMesAtual.aportesExtras || 0),
          origem: "Aporte Extra",
          tipo: "aporte",
        });
      }
      if (Number(rowMesAtual.retiradas || 0) > 0) {
        rowExtras.push({
          data,
          valor: Number(rowMesAtual.retiradas || 0),
          origem: "Retirada",
          tipo: "retirada",
        });
      }
    }

    const diaAporteConfig =
      diasDoAportePorMes[rowMesAtual.mes] ?? diaAportePadrao ?? 5;
    const aportesParticipantes = pessoasEfetivas.map((pessoa, indice) => {
      const participante = findParticipante(rowMesAtual!.participantes || [], pessoa, indice);
      return {
        pessoaId: pessoa.id,
        pessoaNome: pessoa.nome,
        valor: participante ? Number(participante.aporteMensal || 0) : Number(pessoa.aporte_mensal || 0),
        diaAporte: pessoa.diaAporte ?? diaAporteConfig,
      };
    });

    const evolucaoMes = calcularEvolucaoDiariaDoMes({
      dataReferencia: rowMesAtual.dataReferencia,
      saldoInicialMes,
      saldosIniciaisPorPessoa,
      aporteRegular: Number(rowMesAtual.aporteMensal || 0),
      diaAporteRegular: diaAporteConfig,
      aportesParticipantes,
      aportesExtras: rowExtras,
      taxaCdiAnual: Number(result.taxaCdiAnual || 0),
      tipoInvestimento,
      mesSimulacao: rowMesAtual.mes,
      percentualCdi: tipoInvestimento ? undefined : result.percentualCdi,
    });

    const diaCorrespondente =
      evolucaoMes.dias.find((dia) => dia.dia === hoje.dia) ??
      evolucaoMes.dias[evolucaoMes.dias.length - 1];
    if (diaCorrespondente) {
      saldoTotal = Number(diaCorrespondente.saldoFinal || 0);
      for (const pessoa of pessoasEfetivas) {
        if (diaCorrespondente.saldoPorPessoa?.[pessoa.id] !== undefined) {
          saldoPorPessoa[pessoa.id] = Number(diaCorrespondente.saldoPorPessoa[pessoa.id]);
        }
      }
    }
  }

  if (mesesConcluidos.length > 0) {
    const ultimoMes = Math.max(...mesesConcluidos);
    const rowConcluido = (result.detalhesMensais || []).find((row) => row.mes === ultimoMes);
    const concluiuAlemDeHoje =
      !rowMesAtual ||
      ultimoMes > rowMesAtual.mes ||
      (!isMesCivilAtual && ultimoMes >= rowMesAtual.mes);
    if (rowConcluido && concluiuAlemDeHoje) {
      saldoTotal = Number(rowConcluido.totalAcumulado || 0);
      for (const [indice, pessoa] of pessoasEfetivas.entries()) {
        const participante = findParticipante(rowConcluido.participantes || [], pessoa, indice);
        if (participante) saldoPorPessoa[pessoa.id] = Number(participante.saldo || 0);
      }
    }
  }

  normalizarPorPessoa(saldoPorPessoa, pessoasEfetivas, saldoTotal);
  return { saldoTotal, saldoPorPessoa };
}

export function calcularSaldoPlanejadoAtual({
  result,
  pessoas = [],
  extras = [],
  tipoInvestimento,
  hoje,
  diaAportePadrao = 5,
  diasDoAportePorMes = {},
}: SaldoPlanejadoInput): SaldoAtual {
  if (!result) {
    const saldoPorPessoa: Record<string, number> = {};
    pessoas.forEach((pessoa) => {
      saldoPorPessoa[pessoa.id] = Number(pessoa.valorInicial ?? pessoa.valorAtual ?? 0);
    });
    const saldoTotal = pessoas.reduce(
      (total, pessoa) => total + Number(saldoPorPessoa[pessoa.id] || 0),
      0
    );
    return { saldoTotal, saldoPorPessoa };
  }

  const pessoasEfetivas: Pessoa[] =
    pessoas.length > 0
      ? pessoas
      : (result.participantesSnapshot || []).map((p) => ({
          id: p.participanteId,
          nome: p.nome,
          renda_mensal: 0,
          renda_complementar: 0,
          gastos_mensais: 0,
          aporte_mensal: Number(p.aporteMensal || 0),
          valorInicial: Number(p.valorInicial || 0),
          diaAporte: p.diaAporte,
        }));

  const saldoPorPessoa: Record<string, number> = {};
  pessoasEfetivas.forEach((pessoa) => {
    saldoPorPessoa[pessoa.id] = Number(pessoa.valorInicial ?? pessoa.valorAtual ?? 0);
  });

  const rowInicial = (result.detalhesMensais || []).find((row) => row.mes === 0);
  let saldoTotal = Number(rowInicial?.totalAcumulado ?? result.valorJaGuardado ?? 0);
  if (rowInicial?.participantes) {
    pessoasEfetivas.forEach((pessoa, indice) => {
      const participante = findParticipante(rowInicial.participantes || [], pessoa, indice);
      if (participante) saldoPorPessoa[pessoa.id] = Number(participante.saldo || 0);
    });
  }

  const mesesEvolucao = (result.detalhesMensais || [])
    .filter((row) => row.mes > 0)
    .sort((a, b) => a.mes - b.mes);

  for (const row of mesesEvolucao) {
    const mesReferencia = parseMes(row.dataReferencia);
    if (!mesReferencia) continue;

    const antesDoMes =
      hoje.ano < mesReferencia.ano ||
      (hoje.ano === mesReferencia.ano && hoje.mes < mesReferencia.mes);
    if (antesDoMes) break;

    const mesAtual =
      hoje.ano === mesReferencia.ano && hoje.mes === mesReferencia.mes;
    const rowExtras = extras.filter((extra) => {
      const match = String(extra.data || "").match(/^(\d{4})-(\d{2})/);
      return (
        !!match &&
        Number(match[1]) === mesReferencia.ano &&
        Number(match[2]) === mesReferencia.mes
      );
    });
    if (rowExtras.length === 0 && mesReferencia) {
      const data = `${mesReferencia.ano}-${String(mesReferencia.mes).padStart(2, "0")}-01`;
      if (Number(row.aportesExtras || 0) > 0) {
        rowExtras.push({
          data,
          valor: Number(row.aportesExtras || 0),
          origem: "Aporte Extra",
          tipo: "aporte",
        });
      }
      if (Number(row.retiradas || 0) > 0) {
        rowExtras.push({
          data,
          valor: Number(row.retiradas || 0),
          origem: "Retirada",
          tipo: "retirada",
        });
      }
    }

    const evolucaoMes = calcularEvolucaoDiariaDoMes({
      dataReferencia: row.dataReferencia,
      saldoInicialMes: saldoTotal,
      saldosIniciaisPorPessoa: saldoPorPessoa,
      aporteRegular: pessoasEfetivas.reduce(
        (total, pessoa) => total + Number(pessoa.aporte_mensal || 0),
        0
      ),
      diaAporteRegular:
        diasDoAportePorMes[row.mes] ?? diaAportePadrao ?? 5,
      aportesParticipantes: pessoasEfetivas.map((pessoa) => ({
        pessoaId: pessoa.id,
        pessoaNome: pessoa.nome,
        valor: Number(pessoa.aporte_mensal || 0),
        diaAporte: pessoa.diaAporte ?? diasDoAportePorMes[row.mes] ?? diaAportePadrao ?? 5,
      })),
      aportesExtras: rowExtras,
      taxaCdiAnual: Number(result.taxaCdiAnual || 0),
      tipoInvestimento,
      mesSimulacao: row.mes,
      percentualCdi: tipoInvestimento ? undefined : result.percentualCdi,
    });

    const dia = mesAtual
      ? evolucaoMes.dias.find((item) => item.dia === hoje.dia) ??
        evolucaoMes.dias[evolucaoMes.dias.length - 1]
      : evolucaoMes.dias[evolucaoMes.dias.length - 1];

    if (!dia) continue;
    saldoTotal = Number(dia.saldoFinal || 0);
    pessoasEfetivas.forEach((pessoa) => {
      if (dia.saldoPorPessoa?.[pessoa.id] !== undefined) {
        saldoPorPessoa[pessoa.id] = Number(dia.saldoPorPessoa[pessoa.id]);
      }
    });
  }

  normalizarPorPessoa(saldoPorPessoa, pessoasEfetivas, saldoTotal);
  return { saldoTotal, saldoPorPessoa };
}
