import type { Aporte, CenarioSimulacao, SimInput, SimResult, SimRow, Sugestoes } from "./types";
import {
  aliquotaIR,
  calcularCustosExtras,
  calcularEntrada,
  calcularMeta,
  CENARIO_CDI_DELTA,
  mesDaSimulacaoParaData,
  taxaMensalEfetiva,
} from "./rates";

function monthKey(value: string | Date): string {
  if (value instanceof Date) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`;
  }
  return value.slice(0, 7);
}

export function simular(input: SimInput): SimResult {
  const cenario: CenarioSimulacao = input.cenario ?? "realista";
  const taxaCdiEfetiva = Math.max(0, input.taxaCdiAnual + CENARIO_CDI_DELTA[cenario]);
  const meta = calcularMeta(input);
  const custosExtras = calcularCustosExtras(input.valorImovel, input.percentualCustosExtras);
  const valorEntrada = calcularEntrada(input.valorImovel, input.percentualEntrada);
  const faltava = Math.max(0, meta - input.valorJaGuardado);
  const taxaMes = taxaMensalEfetiva(taxaCdiEfetiva, input.percentualCdi);
  const padding = 0;
  const prazoOriginal = input.prazoMaxMeses ?? 600;
  let prazoMax = prazoOriginal;
  let saldoNoMesAtingiu: number | null = null;
  let totalInvestidoNoMesAtingiu: number | null = null;
  let totalRetiradoNoMesAtingiu: number | null = null;
  let inicio: Date;
  if (typeof input.dataInicio === "string" && input.dataInicio) {
    const isoMatch = (input.dataInicio as string).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      inicio = new Date(
        parseInt(isoMatch[1], 10),
        parseInt(isoMatch[2], 10) - 1,
        parseInt(isoMatch[3], 10),
        12,
        0,
        0
      );
    } else {
      inicio = new Date(input.dataInicio);
    }
  } else if (input.dataInicio instanceof Date) {
    inicio = input.dataInicio;
  } else {
    inicio = new Date();
  }
  if (isNaN(inicio.getTime())) {
    inicio = new Date();
  }

  const extrasPorMes = new Map<number, Aporte[]>();
  for (const a of input.aportesExtras) {
    if (a.revertido) continue;
    const mesOffset = mesDaSimulacaoParaData(a.data, inicio);
    if (mesOffset !== null) {
      const list = extrasPorMes.get(mesOffset) ?? [];
      list.push(a);
      extrasPorMes.set(mesOffset, list);
    }
  }

  const extrasMes0List = extrasPorMes.get(0) ?? [];
  const extrasMes0Aportes = extrasMes0List.filter(a => a.tipo !== "retirada").reduce((s, a) => s + a.valor, 0);
  const extrasMes0Retiradas = extrasMes0List.filter(a => a.tipo === "retirada").reduce((s, a) => s + a.valor, 0);
  const netMes0 = extrasMes0Aportes - extrasMes0Retiradas;

  const checkpoints = input.checkpoints ?? [];
  const saldoTeoricoSubstituido = checkpoints.reduce((sum, checkpoint) => sum + checkpoint.valorInicial, 0);
  const saldoSemCheckpoints = input.valorJaGuardado - saldoTeoricoSubstituido;
  const checkpointsAtivos = checkpoints.filter((checkpoint) => monthKey(checkpoint.dataValorAtual) <= monthKey(inicio));
  let saldo = Math.max(0, saldoSemCheckpoints + checkpointsAtivos.reduce((sum, checkpoint) => sum + checkpoint.valorAtual, 0) + netMes0);
  let totalInvestido = saldo;
  let totalRetirado = extrasMes0Retiradas;
  const rows: SimRow[] = [];
  let atingiuMeta = false;
  let mesAtingiu: number | undefined;
  let dataAtingiu: string | undefined;

  const startOfMonth = new Date(inicio.getFullYear(), inicio.getMonth(), 1);
  const safeStartIso = isNaN(startOfMonth.getTime()) ? new Date().toISOString() : startOfMonth.toISOString();
  rows.push({
    mes: 0,
    data: safeStartIso,
    aporteRegular: 0,
    aportesExtras: extrasMes0Aportes,
    retiradas: extrasMes0Retiradas,
    rendimentoBruto: 0,
    imposto: 0,
    rendimentoLiquido: 0,
    saldoAcumulado: saldo,
    totalInvestido,
  });

  if (saldo >= meta) {
    atingiuMeta = true;
    mesAtingiu = 0;
    dataAtingiu = safeStartIso;
    saldoNoMesAtingiu = saldo;
    totalInvestidoNoMesAtingiu = totalInvestido;
    totalRetiradoNoMesAtingiu = totalRetirado;
    prazoMax = input.respeitarPrazoMaximo
      ? Math.max(prazoOriginal, padding)
      : Math.min(prazoOriginal, padding);
  }

  const isIsentoIr = input.tipoInvestimento === "lci_lca" || input.tipoInvestimento === "poupanca";

  for (let mes = 1; mes <= prazoMax; mes++) {
    const dataRef = new Date(inicio.getFullYear(), inicio.getMonth() + mes, 1);
    const dataRefIso = monthKey(dataRef);
    const checkpointsDoMes = checkpoints.filter((c) => monthKey(c.dataValorAtual) === dataRefIso);
    if (checkpointsDoMes.length > 0) {
      const somaCheckpointsAplicados = checkpoints
        .filter((c) => monthKey(c.dataValorAtual) <= dataRefIso)
        .reduce((sum, c) => sum + Math.max(0, c.valorAtual), 0);
      const novoSaldo = Math.max(0, Math.max(0, saldoSemCheckpoints) + somaCheckpointsAplicados);
      const delta = novoSaldo - saldo;
      saldo = novoSaldo;
      totalInvestido += delta;
    }

    const defaultAporte = input.aporteMensalTotal;
    const aporteRegular = input.aportesRegularesEditados?.[mes] ?? defaultAporte;
    const movsMes = extrasPorMes.get(mes) ?? [];
    const aportesExtrasValidos = movsMes.filter(a => a.tipo !== "retirada");
    const retiradasValidas = movsMes.filter(a => a.tipo === "retirada");
    const aportesExtras = aportesExtrasValidos.reduce((s, a) => s + a.valor, 0);
    const retiradas = retiradasValidas.reduce((s, a) => s + a.valor, 0);

    const diaReg = 5;
    const fatorReg = Math.max(0, (30 - diaReg) / 30);
    const rendimentoAportesExtras = aportesExtrasValidos.reduce((s, e) => {
      const d = e.data ? Math.min(Math.max(1, parseInt(e.data.slice(8, 10), 10) || 15), 30) : 15;
      return s + e.valor * ((30 - d) / 30);
    }, 0);

    const baseRendimento = Math.max(0, saldo + (aporteRegular * fatorReg) + rendimentoAportesExtras - retiradas);
    const rendimentoBruto = baseRendimento * taxaMes;
    const dias = mes * 30;
    const ir = isIsentoIr ? 0 : aliquotaIR(dias);
    const imposto = rendimentoBruto * ir;
    const rendimentoLiquido = rendimentoBruto - imposto;

    saldo = Math.max(0, saldo + aporteRegular + aportesExtras - retiradas + rendimentoLiquido);
    totalInvestido += (aporteRegular + aportesExtras - retiradas);
    totalRetirado += retiradas;

    rows.push({
      mes,
      data: dataRef.toISOString(),
      aporteRegular,
      aportesExtras,
      retiradas,
      rendimentoBruto,
      imposto,
      rendimentoLiquido,
      saldoAcumulado: saldo,
      totalInvestido,
    });

    if (!atingiuMeta && mes <= prazoOriginal && saldo >= meta) {
      atingiuMeta = true;
      mesAtingiu = mes;
      dataAtingiu = dataRef.toISOString();
      saldoNoMesAtingiu = saldo;
      totalInvestidoNoMesAtingiu = totalInvestido;
      totalRetiradoNoMesAtingiu = totalRetirado;
      prazoMax = input.respeitarPrazoMaximo
        ? Math.max(prazoOriginal, mes + padding)
        : Math.min(prazoOriginal + padding, mes + padding);
    }
  }

  let sugestoes: Sugestoes | undefined;
  if (!input.pularSugestoes && !atingiuMeta && input.prazoMaxMeses && input.prazoMaxMeses > 0 && input.prazoMaxMeses < 600) {
    const aporteNecessario = aporteNecessarioParaPrazo({
      ...input,
      cenario: "realista",
      taxaCdiAnual: taxaCdiEfetiva,
      prazoMeses: input.prazoMaxMeses,
    });
    const aumentoAporteNecessario = Math.max(0, aporteNecessario - input.aporteMensalTotal);

    const simSemPrazo = simular({ ...input, cenario, prazoMaxMeses: 600, mesesExtrasAposMeta: 0, pularSugestoes: true });
    const novoPrazoNecessarioMeses = simSemPrazo.mesAtingiuMeta ?? 600;

    const prazo = input.prazoMaxMeses;
    let loV = 0;
    let hiV = input.valorImovel;
    for (let i = 0; i < 50; i++) {
      const midV = (loV + hiV) / 2;
      const t = simular({ ...input, cenario, valorImovel: midV, prazoMaxMeses: prazo, mesesExtrasAposMeta: 0, pularSugestoes: true });
      if (t.atingiuMeta) loV = midV; else hiV = midV;
    }
    const reducaoImovelNecessaria = Math.max(0, input.valorImovel - Math.floor(loV));

    sugestoes = { aumentoAporteNecessario, novoPrazoNecessarioMeses, reducaoImovelNecessaria };
  }

  return {
    meta,
    custosExtras,
    valorEntrada,
    faltava,
    rows,
    atingiuMeta,
    mesAtingiuMeta: mesAtingiu,
    dataAtingiuMeta: dataAtingiu,
    saldoFinal: saldoNoMesAtingiu ?? rows[rows.length - 1]?.saldoAcumulado ?? input.valorJaGuardado,
    totalInvestido: totalInvestidoNoMesAtingiu ?? rows[rows.length - 1]?.totalInvestido ?? input.valorJaGuardado,
    totalRetirado: totalRetiradoNoMesAtingiu ?? totalRetirado,
    lucroLiquido:
      (saldoNoMesAtingiu ?? rows[rows.length - 1]?.saldoAcumulado ?? input.valorJaGuardado)
      - (totalInvestidoNoMesAtingiu ?? rows[rows.length - 1]?.totalInvestido ?? input.valorJaGuardado),
    cenario,
    sugestoes,
  };
}

export function mesesParaMeta(input: Omit<SimInput, "prazoMaxMeses">): number | null {
  const r = simular({ ...input, prazoMaxMeses: 600, mesesExtrasAposMeta: 0, pularSugestoes: true });
  return r.mesAtingiuMeta ?? null;
}

export function aporteNecessarioParaPrazo(input: Omit<SimInput, "aporteMensalTotal" | "prazoMaxMeses"> & { prazoMeses: number }): number {
  const meta = calcularMeta(input);
  if (input.valorJaGuardado >= meta) return 0;
  let lo = 0;
  let hi = Math.max(meta, 1);
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const r = simular({ ...input, aporteMensalTotal: mid, prazoMaxMeses: input.prazoMeses, mesesExtrasAposMeta: 0, pularSugestoes: true });
    const final = r.rows[r.rows.length - 1]?.saldoAcumulado ?? 0;
    if (final >= meta) hi = mid; else lo = mid;
  }
  return Math.ceil(hi);
}
