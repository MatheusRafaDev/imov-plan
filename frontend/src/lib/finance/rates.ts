import type { CenarioSimulacao, SimInput } from "./types";

// Variação do CDI aplicada por cenário (pontos percentuais absolutos sobre taxaCdiAnual)
export const CENARIO_CDI_DELTA: Record<CenarioSimulacao, number> = {
  pessimista: -2.0,
  realista: 0,
  otimista: 2.0,
};

export function calcularEntrada(valorImovel: number, percentualEntrada: number) {
  return (valorImovel * percentualEntrada) / 100;
}

export function calcularCustosExtras(valorImovel: number, percentualCustosExtras: number) {
  return (valorImovel * percentualCustosExtras) / 100;
}

export function calcularMeta(input: Pick<SimInput, "valorImovel" | "percentualEntrada" | "percentualCustosExtras" | "metaGeral">) {
  if (Number(input.metaGeral || 0) > 0) return Number(input.metaGeral);
  return calcularEntrada(input.valorImovel, input.percentualEntrada) + calcularCustosExtras(input.valorImovel, input.percentualCustosExtras);
}

// IR regressivo (renda fixa)
export function aliquotaIR(diasCorridos: number): number {
  if (diasCorridos <= 180) return 0.225;
  if (diasCorridos <= 360) return 0.20;
  if (diasCorridos <= 720) return 0.175;
  return 0.15;
}

export function taxaMensalEfetiva(taxaCdiAnual: number, percentualCdi: number) {
  const anual = (taxaCdiAnual / 100) * (percentualCdi / 100);
  return Math.pow(1 + anual, 1 / 12) - 1;
}

export function taxaMensalEfetivaPorTipoInvestimento(taxaCdiAnual: number, tipo?: string) {
  return taxaMensalEfetiva(taxaCdiAnual, percentualCdiPorTipoInvestimento(tipo));
}

export function taxaDiariaEfetivaPorTipoInvestimento(taxaCdiAnual: number, tipo?: string) {
  const anual = (taxaCdiAnual / 100) * (percentualCdiPorTipoInvestimento(tipo) / 100);
  if (anual <= 0) return 0;
  // Convenção padrão do mercado financeiro brasileiro: 252 dias úteis no ano
  return Math.pow(1 + anual, 1 / 252) - 1;
}

export function rendimentoEstimadoDiario(valor: number, taxaCdiAnual: number, tipo?: string) {
  if (valor <= 0) return 0;
  return valor * taxaDiariaEfetivaPorTipoInvestimento(taxaCdiAnual, tipo);
}

export function rendimentoEstimadoMensal(valor: number, taxaCdiAnual: number, tipo?: string) {
  return valor * taxaMensalEfetivaPorTipoInvestimento(taxaCdiAnual, tipo);
}

export function rendimentoEstimadoAnual(valor: number, taxaCdiAnual: number, tipo?: string) {
  const mensal = taxaMensalEfetivaPorTipoInvestimento(taxaCdiAnual, tipo);
  return valor * (Math.pow(1 + mensal, 12) - 1);
}

export function percentualCdiPorTipoInvestimento(tipo?: string) {
  switch (tipo) {
    case "poupanca":
      return 70;
    case "conta_corrente":
      return 25;
    case "cdb_100":
    case "tesouro_selic":
    case "fundo_di":
    case "lci_lca":
      return 100;
    case "cdb_120":
      return 120;
    default:
      return 100;
  }
}

export function nomeTipoInvestimento(tipo?: string) {
  switch (tipo) {
    case "poupanca":
      return "Poupança";
    case "conta_corrente":
      return "Conta Corrente";
    case "cdb_100":
      return "CDB / Renda Fixa";
    case "cdb_120":
      return "CDB 120% CDI";
    case "lci_lca":
      return "LCI / LCA";
    case "tesouro_selic":
      return "Tesouro Selic";
    case "fundo_di":
      return "Fundo DI";
    default:
      return "Investimento";
  }
}

export function taxaCdiAnualEstimadoPorTipo(tipo: string | undefined, taxaCdiAnual = 10.5) {
  return (taxaCdiAnual * percentualCdiPorTipoInvestimento(tipo)) / 100;
}

export function totalMesMaisRendimentoLiquido(totalMes: number, rendimentoLiquido: number) {
  return totalMes + rendimentoLiquido;
}

function calcularDataPascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

function isFeriadoNacional(data: Date): boolean {
  const ano = data.getUTCFullYear();
  const mes = data.getUTCMonth();
  const dia = data.getUTCDate();
  const mesDia = `${String(mes + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;

  const feriadosFixos = new Set([
    "01-01",
    "04-21",
    "05-01",
    "09-07",
    "10-12",
    "11-02",
    "11-15",
    "12-25",
  ]);
  if (ano >= 2024) feriadosFixos.add("11-20");
  if (feriadosFixos.has(mesDia)) return true;

  const pascoa = calcularDataPascoa(ano);
  const diaMillis = 24 * 60 * 60 * 1000;
  const carnavalSegunda = pascoa.getTime() - 48 * diaMillis;
  const carnavalTerca = pascoa.getTime() - 47 * diaMillis;
  const sextaSanta = pascoa.getTime() - 2 * diaMillis;
  const corpusChristi = pascoa.getTime() + 60 * diaMillis;
  const timestamp = Date.UTC(ano, mes, dia);

  return [carnavalSegunda, carnavalTerca, sextaSanta, corpusChristi].includes(timestamp);
}

/**
 * Considera como dia útil financeiro apenas dias de semana que não são feriados
 * nacionais ou bancários. Feriados estaduais e municipais dependem da localização.
 */
export function isDiaUtilFinanceiro(data: Date): boolean {
  const diaSemana = data.getUTCDay();
  return diaSemana >= 1 && diaSemana <= 5 && !isFeriadoNacional(data);
}

/**
 * Conta a quantidade de dias úteis financeiros entre duas datas.
 */
export function contarDiasUteis(dataInicio: Date | string, dataFim: Date | string): number {
  const d1 = typeof dataInicio === "string" ? new Date(dataInicio.includes("T") ? dataInicio : `${dataInicio}T12:00:00`) : new Date(dataInicio);
  const d2 = typeof dataFim === "string" ? new Date(dataFim.includes("T") ? dataFim : `${dataFim}T12:00:00`) : new Date(dataFim);

  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime()) || d2 <= d1) return 0;

  let count = 0;
  const cur = new Date(d1);
  cur.setHours(12, 0, 0, 0);
  const end = new Date(d2);
  end.setHours(12, 0, 0, 0);

  while (cur < end) {
    cur.setDate(cur.getDate() + 1);
    if (isDiaUtilFinanceiro(cur)) {
      count++;
    }
  }
  return count;
}

export function mesDaSimulacaoParaData(dataISO: string, inicio: Date): number | null {
  if (!dataISO) return null;
  const isoMatch = dataISO.match(/^(\d{4})-(\d{2})-(\d{2})/);
  let ano: number;
  let mesIdx: number;
  if (isoMatch) {
    ano = parseInt(isoMatch[1], 10);
    mesIdx = parseInt(isoMatch[2], 10) - 1;
  } else {
    const d = new Date(dataISO);
    if (isNaN(d.getTime())) return null;
    ano = d.getFullYear();
    mesIdx = d.getMonth();
  }
  const offset = (ano - inicio.getFullYear()) * 12 + (mesIdx - inicio.getMonth());
  return offset >= 0 ? offset : null;
}

export function mesesEntre(inicioISO: string, fimISO: string): number {
  const [inicioAno, inicioMes] = inicioISO.split("-").map(Number);
  const [fimAno, fimMes] = fimISO.split("-").map(Number);
  if (!inicioAno || !inicioMes || !fimAno || !fimMes) return 1;

  const m = (fimAno - inicioAno) * 12 + (fimMes - inicioMes);
  return Math.max(1, m);
}

export const brl = (n: number | undefined | null) =>
  (n ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });

export const formatBrlCompact = (n: number | undefined | null) => {
  const val = n ?? 0;
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    const m = (abs / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    return `${sign}R$ ${m}M`;
  }
  if (abs % 1 === 0) {
    return `${sign}R$ ${abs.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
  }
  return `${sign}R$ ${abs.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
