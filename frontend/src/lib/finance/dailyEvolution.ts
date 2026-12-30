import type { AporteParticipanteConfig, EvolucaoDiaItem, EvolucaoMesResultado } from "./types";
import {
  aliquotaIR,
  contarDiasUteis,
  isDiaUtilFinanceiro,
  rendimentoEstimadoDiario,
  taxaDiariaEfetivaPorTipoInvestimento,
} from "./rates";

/**
 * Calcula o saldo composto acumulado a partir de um valor base, taxa e quantidade de dias úteis decorridos.
 * Saldo(t) = Saldo_0 * (1 + taxaDiaria)^dias
 */
export function calcularSaldoCompostoDiario(
  valorBase: number,
  diasUteis: number,
  taxaCdiAnual: number,
  tipo?: string
): { saldoAtualizado: number; rendimentoAcumulado: number; rendimentoNaqueleDia: number } {
  if (valorBase <= 0) {
    return { saldoAtualizado: 0, rendimentoAcumulado: 0, rendimentoNaqueleDia: 0 };
  }

  const taxaDiaria = taxaDiariaEfetivaPorTipoInvestimento(taxaCdiAnual, tipo);
  if (taxaDiaria <= 0 || diasUteis <= 0) {
    return {
      saldoAtualizado: valorBase,
      rendimentoAcumulado: 0,
      rendimentoNaqueleDia: valorBase * taxaDiaria,
    };
  }

  const saldoAtualizado = valorBase * Math.pow(1 + taxaDiaria, diasUteis);
  const rendimentoAcumulado = saldoAtualizado - valorBase;
  const rendimentoNaqueleDia = saldoAtualizado * taxaDiaria;

  return {
    saldoAtualizado,
    rendimentoAcumulado,
    rendimentoNaqueleDia,
  };
}

/**
 * Calcula a evolução do saldo e do rendimento dia a dia até hoje com base na data do saldo informado.
 */
export function calcularEvolucaoDiariaAteHoje(
  valorBase: number,
  dataReferencia: string | Date | null | undefined,
  taxaCdiAnual: number,
  tipo?: string
) {
  if (!dataReferencia || valorBase <= 0) {
    const rendimentoNaqueleDia = rendimentoEstimadoDiario(valorBase, taxaCdiAnual, tipo);
    return {
      saldoAtualizado: valorBase,
      rendimentoAcumulado: 0,
      rendimentoNaqueleDia,
      diasUteisDecorridos: 0,
    };
  }

  const hoje = new Date();
  const diasUteis = contarDiasUteis(dataReferencia, hoje);
  const resultado = calcularSaldoCompostoDiario(valorBase, diasUteis, taxaCdiAnual, tipo);

  return {
    ...resultado,
    diasUteisDecorridos: diasUteis,
  };
}

/**
 * Retorna marcos de projeção para demonstrar como o rendimento cresce dia a dia
 * devido aos juros compostos diários (ex: Hoje, 7 dias, 30 dias, 90 dias, 180 dias, 252 dias).
 */
export function gerarMarcosEvolucaoDiaria(
  valorBase: number,
  taxaCdiAnual: number,
  tipo?: string
) {
  const marcos = [
    { label: "Hoje (Início)", diasUteis: 0 },
    { label: "Em 7 dias úteis", diasUteis: 7 },
    { label: "Em 30 dias úteis", diasUteis: 30 },
    { label: "Em 60 dias úteis (~3 meses)", diasUteis: 60 },
    { label: "Em 126 dias úteis (~6 meses)", diasUteis: 126 },
    { label: "Em 252 dias úteis (1 ano)", diasUteis: 252 },
  ];

  return marcos.map((m) => {
    const { saldoAtualizado, rendimentoAcumulado, rendimentoNaqueleDia } =
      calcularSaldoCompostoDiario(valorBase, m.diasUteis, taxaCdiAnual, tipo);
    return {
      label: m.label,
      diasUteis: m.diasUteis,
      saldo: saldoAtualizado,
      rendimentoAcumulado,
      rendimentoNaqueleDia,
    };
  });
}

/**
 * Calcula a evolução detalhada dia a dia de um mês específico,
 * considerando os dias exatos em que cada participante aporta (ou dia padrão geral)
 * e eventuais aportes extras.
 */
export function calcularEvolucaoDiariaDoMes(params: {
  dataReferencia: string | Date;
  saldoInicialMes: number;
  aporteRegular: number;
  diaAporteRegular?: number;
  aportesParticipantes?: AporteParticipanteConfig[];
  saldosIniciaisPorPessoa?: Record<string, number>;
  aportesExtras?: Array<{
    data?: string;
    valor: number;
    origem?: string;
    pessoaNome?: string;
    pessoaId?: string;
    tipo?: "aporte" | "retirada";
    revertido?: boolean;
  }>;
  taxaCdiAnual: number;
  tipoInvestimento?: string;
  mesSimulacao?: number;
  percentualCdi?: number;
}): EvolucaoMesResultado {
  let ano = 0;
  let mesIndex = 0;
  if (typeof params.dataReferencia === "string") {
    const match = params.dataReferencia.match(/^(\d{4})-(\d{2})/);
    if (match) {
      ano = parseInt(match[1], 10);
      mesIndex = parseInt(match[2], 10) - 1;
    }
  }
  if (!ano || Number.isNaN(mesIndex) || mesIndex < 0) {
    const dRef = typeof params.dataReferencia === "string"
      ? new Date(params.dataReferencia.includes("T") ? params.dataReferencia : `${params.dataReferencia}T12:00:00Z`)
      : new Date(params.dataReferencia);
    ano = dRef.getUTCFullYear() || new Date().getUTCFullYear();
    mesIndex = !Number.isNaN(dRef.getUTCMonth()) ? dRef.getUTCMonth() : new Date().getUTCMonth();
  }
  const mesNum = mesIndex + 1;

  const diasNoMes = new Date(Date.UTC(ano, mesNum, 0)).getUTCDate();
  const diaAporteConfigurado = Math.min(Math.max(1, params.diaAporteRegular ?? 5), diasNoMes);

  const diasSemanaNomes = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const mesesNomes = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
  ];

  const taxaDiaria =
    params.percentualCdi !== undefined && params.percentualCdi > 0
      ? (() => {
          const anual = (params.taxaCdiAnual / 100) * (params.percentualCdi / 100);
          return anual <= 0 ? 0 : Math.pow(1 + anual, 1 / 252) - 1;
        })()
      : taxaDiariaEfetivaPorTipoInvestimento(params.taxaCdiAnual, params.tipoInvestimento);

  let saldoAtual = Math.max(0, params.saldoInicialMes || 0);
  let totalRendimentoMes = 0;
  let totalAporteRegularMes = 0;
  let totalAportesExtrasMes = 0;
  let totalRetiradasMes = 0;
  let diasUteisTotais = 0;

  // Inicializa saldos individuais diários
  const saldosPessoasAtual: Record<string, number> = {};
  const pids = (params.aportesParticipantes || []).map((ap, idx) => ap.pessoaId || `p-${idx}`);
  if (params.aportesParticipantes && params.aportesParticipantes.length > 0) {
    const totalPessoas = params.aportesParticipantes.length;
    params.aportesParticipantes.forEach((_ap, idx) => {
      const pid = pids[idx];
      if (params.saldosIniciaisPorPessoa && params.saldosIniciaisPorPessoa[pid] !== undefined) {
        saldosPessoasAtual[pid] = Number(params.saldosIniciaisPorPessoa[pid]) || 0;
      } else {
        saldosPessoasAtual[pid] = totalPessoas > 0 ? (params.saldoInicialMes / totalPessoas) : 0;
      }
    });
  }

  const dias: EvolucaoDiaItem[] = [];

  for (let dia = 1; dia <= diasNoMes; dia++) {
    const dataDia = new Date(Date.UTC(ano, mesIndex, dia, 12, 0, 0));
    const diaSemanaIdx = dataDia.getUTCDay();
    const diaSemana = diasSemanaNomes[diaSemanaIdx];
    const isDiaUtil = isDiaUtilFinanceiro(dataDia);
    if (isDiaUtil) diasUteisTotais++;

    const diaIso = `${ano}-${String(mesNum).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;

    let aporteReg = 0;
    const aportesRegularesDesteDia: Array<{ pessoaId?: string; pessoaNome?: string; valor: number }> = [];
    const aportesDoDiaPorPessoa: Record<string, number> = {};
    const aporteRegularPorPessoa: Record<string, number> = {};
    const extrasPorPessoa: Record<string, number> = {};

    if (params.aportesParticipantes && params.aportesParticipantes.length > 0) {
      params.aportesParticipantes.forEach((ap, idx) => {
        const pid = pids[idx];
        aportesDoDiaPorPessoa[pid] = 0;
        aporteRegularPorPessoa[pid] = 0;
        extrasPorPessoa[pid] = 0;
        const diaPessoa = Math.min(Math.max(1, ap.diaAporte ?? 5), diasNoMes);
        if (diaPessoa === dia && (ap.valor || 0) > 0) {
          const val = Math.max(0, ap.valor);
          aporteReg += val;
          aportesDoDiaPorPessoa[pid] = val;
          aporteRegularPorPessoa[pid] = val;
          aportesRegularesDesteDia.push({
            pessoaId: ap.pessoaId,
            pessoaNome: ap.pessoaNome || "Participante",
            valor: val,
          });
        }
      });
    } else {
      const isDiaAporteRegular = dia === diaAporteConfigurado;
      aporteReg = isDiaAporteRegular ? Math.max(0, params.aporteRegular || 0) : 0;
      if (isDiaAporteRegular && aporteReg > 0) {
        aportesRegularesDesteDia.push({
          pessoaNome: "Aporte Mensal",
          valor: aporteReg,
        });
      }
    }

    totalAporteRegularMes += aporteReg;

    const extrasDesteDia = (params.aportesExtras || []).filter(e => {
      if (!e.data || e.revertido) return false;
      const iso = e.data.split("T")[0];
      return iso === diaIso;
    });

    const aportesExtrasValidos = extrasDesteDia.filter(e => e.tipo !== "retirada");
    const retiradasValidas = extrasDesteDia.filter(e => e.tipo === "retirada");

    const somaExtrasDia = aportesExtrasValidos.reduce((s, e) => s + (Number(e.valor) || 0), 0);
    const somaRetiradasDia = retiradasValidas.reduce((s, e) => s + Math.abs(Number(e.valor) || 0), 0);
    totalAportesExtrasMes += somaExtrasDia;
    totalRetiradasMes += somaRetiradasDia;

    const distributeSharedAmount = (signedAmount: number) => {
      if (pids.length === 0 || signedAmount === 0) return;
      const totalBase = pids.reduce((sum, pid) => sum + Math.max(0, saldosPessoasAtual[pid] || 0), 0);
      pids.forEach((pid) => {
        const share = totalBase > 0
          ? Math.max(0, saldosPessoasAtual[pid] || 0) / totalBase
          : 1 / pids.length;
        const delta = signedAmount * share;
        aportesDoDiaPorPessoa[pid] = (aportesDoDiaPorPessoa[pid] || 0) + delta;
        extrasPorPessoa[pid] = (extrasPorPessoa[pid] || 0) + delta;
      });
    };

    aportesExtrasValidos.forEach(e => {
      const val = Number(e.valor) || 0;
      if (e.pessoaId && aportesDoDiaPorPessoa[e.pessoaId] !== undefined) {
        aportesDoDiaPorPessoa[e.pessoaId] += val;
        extrasPorPessoa[e.pessoaId] = (extrasPorPessoa[e.pessoaId] || 0) + val;
      } else {
        distributeSharedAmount(val);
      }
    });

    retiradasValidas.forEach(e => {
      const val = Math.abs(Number(e.valor) || 0);
      if (e.pessoaId && aportesDoDiaPorPessoa[e.pessoaId] !== undefined) {
        aportesDoDiaPorPessoa[e.pessoaId] -= val;
        extrasPorPessoa[e.pessoaId] = (extrasPorPessoa[e.pessoaId] || 0) - val;
      } else {
        distributeSharedAmount(-val);
      }
    });

    const totalAportesDoDia = aporteReg + somaExtrasDia - somaRetiradasDia;
    const saldoInicial = saldoAtual;

    // Convenção de mercado: o rendimento do dia D incide sobre o saldo de abertura (saldoInicial).
    const isIsentoIr = params.tipoInvestimento === "lci_lca" || params.tipoInvestimento === "poupanca";
    const rendimentoBrutoDoDia = isDiaUtil && saldoInicial > 0 ? saldoInicial * taxaDiaria : 0;
    const diasDecorridos =
      params.mesSimulacao && params.mesSimulacao >= 1
        ? (params.mesSimulacao - 1) * 30 + dia
        : dia;
    const irAliquota = isIsentoIr ? 0 : aliquotaIR(diasDecorridos);
    const impostoDoDia = rendimentoBrutoDoDia * irAliquota;
    const rendimentoLiquidoDoDia = rendimentoBrutoDoDia - impostoDoDia;
    const rendimentoDoDia = rendimentoLiquidoDoDia;
    totalRendimentoMes += rendimentoLiquidoDoDia;

    const saldoAposAporte = Math.max(0, saldoInicial + totalAportesDoDia);
    const saldoFinal = saldoAposAporte + rendimentoLiquidoDoDia;
    saldoAtual = saldoFinal;

    const saldoDiarioPorPessoaSnapshot: Record<string, number> = {};
    const rendimentoPorPessoaSnapshot: Record<string, number> = {};
    if (params.aportesParticipantes && params.aportesParticipantes.length > 0) {
      const totalSaldosAbertura = pids.reduce((acc, pid) => acc + Math.max(0, saldosPessoasAtual[pid] || 0), 0);

      pids.forEach((pid) => {
        const saldoAberturaPessoa = Math.max(0, saldosPessoasAtual[pid] || 0);
        const proporcao = totalSaldosAbertura > 0
          ? (saldoAberturaPessoa / totalSaldosAbertura)
          : (1 / pids.length);
        const rendimentoPessoa = rendimentoDoDia * proporcao;
        const saldoAposAportePessoa = Math.max(0, (saldosPessoasAtual[pid] || 0) + (aportesDoDiaPorPessoa[pid] || 0));
        const saldoFinalPessoa = Math.max(0, saldoAposAportePessoa + rendimentoPessoa);
        saldosPessoasAtual[pid] = saldoFinalPessoa;
        saldoDiarioPorPessoaSnapshot[pid] = saldoFinalPessoa;
        rendimentoPorPessoaSnapshot[pid] = rendimentoPessoa;
      });
    }

    dias.push({
      dia,
      dataISO: diaIso,
      diaSemana,
      isDiaUtil,
      saldoInicial,
      aporteRegular: aporteReg,
      detalhesAportesRegulares: aportesRegularesDesteDia,
      aportesExtras: somaExtrasDia,
      detalhesExtras: extrasDesteDia.map(e => ({
        origem: e.origem || (e.tipo === "retirada" ? "Retirada" : "Aporte Extra"),
        valor: Number(e.valor) || 0,
        pessoaNome: e.pessoaNome,
        pessoaId: e.pessoaId,
        tipo: e.tipo === "retirada" ? "retirada" : "aporte",
      })),
      totalAportesDoDia,
      saldoAposAporte,
      rendimentoDoDia,
      rendimentoAcumuladoAteDia: totalRendimentoMes,
      saldoFinal,
      isDiaAporteRegular: aportesRegularesDesteDia.length > 0,
      saldoPorPessoa: Object.keys(saldoDiarioPorPessoaSnapshot).length > 0 ? saldoDiarioPorPessoaSnapshot : undefined,
      aportePorPessoa: Object.keys(aportesDoDiaPorPessoa).length > 0 ? aportesDoDiaPorPessoa : undefined,
      aporteRegularPorPessoa: Object.keys(aporteRegularPorPessoa).length > 0 ? aporteRegularPorPessoa : undefined,
      extrasPorPessoa: Object.keys(extrasPorPessoa).length > 0 ? extrasPorPessoa : undefined,
      rendimentoPorPessoa: Object.keys(rendimentoPorPessoaSnapshot).length > 0 ? rendimentoPorPessoaSnapshot : undefined,
    });
  }

  return {
    ano,
    mes: mesNum,
    nomeMes: `${mesesNomes[mesIndex]}/${ano}`,
    saldoInicialMes: params.saldoInicialMes,
    totalAporteRegular: totalAporteRegularMes,
    totalAportesExtras: totalAportesExtrasMes,
    totalRetiradasMes,
    totalAportesMes: totalAporteRegularMes + totalAportesExtrasMes - totalRetiradasMes,
    totalRendimentoMes,
    saldoFinalMes: saldoAtual,
    diasUteisTotais,
    diaAporteConfigurado,
    dias,
  };
}
