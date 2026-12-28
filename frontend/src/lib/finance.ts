// Lógica financeira — pura, testável, sem React.
// Convenções: valores em BRL, taxas em % a.a.

export type Aporte = {
  data: string; // ISO
  valor: number;
  origem: string;
  pessoaNome?: string;
  pessoaId?: string;
  checked?: boolean;
  tipo?: "aporte" | "retirada";
  motivo?: string;
  revertido?: boolean;
  revertidoEm?: string;
};

export type CenarioSimulacao = "pessimista" | "realista" | "otimista";

// Variação do CDI aplicada por cenário (pontos percentuais absolutos sobre taxaCdiAnual)
const CENARIO_CDI_DELTA: Record<CenarioSimulacao, number> = {
  pessimista: -2.0,
  realista: 0,
  otimista: 2.0,
};

export type SimInput = {
  nomePlano?: string;
  valorImovel: number;
  percentualEntrada: number; // ex 20
  percentualCustosExtras: number; // ex 5 (ITBI+escritura+registro estimado)
  metaGeral?: number;
  valorJaGuardado: number;
  aporteMensalTotal: number; // soma dos aportes do casal
  aportesRegularesEditados?: Record<number, number>; // mes -> novo aporte
  taxaCdiAnual: number; // ex 13.65 (%)
  percentualCdi: number; // ex 100 (% do CDI que o investimento rende)
  aportesExtras: Aporte[]; // datados
  prazoMaxMeses?: number; // referência frontend; o backend usa 360 como fallback
  respeitarPrazoMaximo?: boolean; // mantém o prazo informado na tabela mesmo após atingir a meta
  mesesExtrasAposMeta?: number; // legado; não adiciona meses após atingir a meta
  dataInicio?: Date;
  tipoInvestimento?: string; // ex "poupanca", "cdb_100", "tesouro_selic"
  cenario?: CenarioSimulacao; // default "realista"
  estado?: string; // UF do imóvel ex: "SP"
  cidade?: string; // Cidade do imóvel ex: "São Paulo"
  /** Uso interno: pula o cálculo de sugestões para evitar recursão infinita
   * quando simular() é chamado de dentro de aporteNecessarioParaPrazo/mesesParaMeta. */
  pularSugestoes?: boolean;
  checkpoints?: {
    valorInicial: number;
    valorAtual: number;
    dataValorAtual: string;
  }[];
};

export type Sugestoes = {
  /** Aporte mensal adicional necessário para cumprir o prazo (R$) */
  aumentoAporteNecessario: number;
  /** Em quantos meses a meta seria atingida com o aporte atual */
  novoPrazoNecessarioMeses: number;
  /** Qual valor de imóvel se encaixa no prazo/aporte atuais */
  reducaoImovelNecessaria: number;
};

export type SimRow = {
  mes: number;
  data: string; // ISO mês de referência
  aporteRegular: number;
  aportesExtras: number;
  retiradas: number;
  rendimentoBruto: number;
  imposto: number;
  rendimentoLiquido: number;
  saldoAcumulado: number; // após rendimento e impostos do mês
  totalInvestido: number; // soma de tudo que entrou líquido (sem rendimento)
};

// Calcula o índice do mês da simulação (0, 1, 2...) em que uma data de aporte cai,
// relativo ao mês de início.
// Retorna 0 para a competência inicial (mês da dataInicio).
// Retorna null se a data for estritamente anterior ao mês inicial do plano.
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

export type SimResult = {
  meta: number;
  custosExtras: number;
  valorEntrada: number;
  faltava: number;
  rows: SimRow[];
  atingiuMeta: boolean;
  mesAtingiuMeta?: number;
  dataAtingiuMeta?: string;
  saldoFinal: number;
  totalInvestido: number;
  totalRetirado: number;
  lucroLiquido: number;
  cenario: CenarioSimulacao;
  /** Populado apenas quando a meta não é atingida dentro de prazoMaxMeses */
  sugestoes?: Sugestoes;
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

// Para simplicidade pedagógica: aplicamos IR sobre o rendimento mensal usando a alíquota
// referente ao tempo decorrido desde o início do plano (modelo conservador, próximo de fundos DI com come-cotas + ajuste no resgate).
// Para um modelo mais fiel por aporte FIFO, refatorar futuramente.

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

export type AporteParticipanteConfig = {
  pessoaId?: string;
  pessoaNome?: string;
  valor: number;
  diaAporte: number;
};

export type EvolucaoDiaItem = {
  dia: number;
  dataISO: string;
  diaSemana: string;
  isDiaUtil: boolean;
  saldoInicial: number;
  aporteRegular: number;
  detalhesAportesRegulares: Array<{ pessoaId?: string; pessoaNome?: string; valor: number }>;
  aportesExtras: number;
  detalhesExtras: Array<{ origem: string; valor: number; pessoaNome?: string; pessoaId?: string; tipo?: "aporte" | "retirada" }>;
  totalAportesDoDia: number;
  saldoAposAporte: number;
  rendimentoDoDia: number;
  rendimentoAcumuladoAteDia: number;
  saldoFinal: number;
  isDiaAporteRegular: boolean;
  saldoPorPessoa?: Record<string, number>;
  aportePorPessoa?: Record<string, number>;
  aporteRegularPorPessoa?: Record<string, number>;
  extrasPorPessoa?: Record<string, number>;
  rendimentoPorPessoa?: Record<string, number>;
};

export type EvolucaoMesResultado = {
  ano: number;
  mes: number;
  nomeMes: string;
  saldoInicialMes: number;
  totalAporteRegular: number;
  totalAportesExtras: number;
  totalRetiradasMes: number;
  totalAportesMes: number;
  totalRendimentoMes: number;
  saldoFinalMes: number;
  diasUteisTotais: number;
  diaAporteConfigurado: number;
  dias: EvolucaoDiaItem[];
};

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

    // Aportes Regulares por participante ou pelo dia padrão configurado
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

    // Adiciona extras individuais ou distribui extras "Conjunto" proporcionalmente
    aportesExtrasValidos.forEach(e => {
      const val = Number(e.valor) || 0;
      if (e.pessoaId && aportesDoDiaPorPessoa[e.pessoaId] !== undefined) {
        aportesDoDiaPorPessoa[e.pessoaId] += val;
        extrasPorPessoa[e.pessoaId] = (extrasPorPessoa[e.pessoaId] || 0) + val;
      } else {
        distributeSharedAmount(val);
      }
    });

    // Subtrai retiradas individuais ou distribui retiradas "Conjunto" proporcionalmente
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
    // Aportes e retiradas do dia D passam a compor a base de rendimento no dia seguinte (D+1).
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

    // Atualiza saldo individual diário de cada pessoa (proporção calculada sobre saldos de abertura — D+1)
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

export function simular(input: SimInput): SimResult {
  const cenario: CenarioSimulacao = input.cenario ?? "realista";
  const taxaCdiEfetiva = Math.max(0, input.taxaCdiAnual + CENARIO_CDI_DELTA[cenario]);
  const meta = calcularMeta(input);
  const custosExtras = calcularCustosExtras(input.valorImovel, input.percentualCustosExtras);
  const valorEntrada = calcularEntrada(input.valorImovel, input.percentualEntrada);
  const faltava = Math.max(0, meta - input.valorJaGuardado);
  const taxaMes = taxaMensalEfetiva(taxaCdiEfetiva, input.percentualCdi);
  const padding = 0;
  const prazoOriginal = input.prazoMaxMeses ?? 600; // referência frontend; não é o fallback do backend
  let prazoMax = prazoOriginal;
  let saldoNoMesAtingiu: number | null = null;
  let totalInvestidoNoMesAtingiu: number | null = null;
  let totalRetiradoNoMesAtingiu: number | null = null;
  let inicio: Date;
  if (typeof input.dataInicio === 'string' && input.dataInicio) {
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

  // Registro inicial (Mês 0) – exibe o saldo ao início do plano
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

    // Pro-rata de rendimentos:
    // O saldo de abertura rende pelos 30 dias do mês.
    // O aporte regular rende a partir do dia 5 padrão (fator 25/30).
    // Aportes extras rendem a partir de sua data de crédito ((30 - dia)/30).
    // Retiradas são deduzidas da base de rendimento.
    const diaReg = 5; // referência frontend; o backend usa o dia real de cada pessoa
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

    // Registra quando a meta foi atingida dentro do prazo original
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


  // ── Sugestões quando a meta não é atingida no prazo ──
  let sugestoes: Sugestoes | undefined;
  if (!input.pularSugestoes && !atingiuMeta && input.prazoMaxMeses && input.prazoMaxMeses > 0 && input.prazoMaxMeses < 600) {
    // 1. Aporte adicional necessário para cumprir o prazo atual
    const aporteNecessario = aporteNecessarioParaPrazo({
      ...input,
      cenario: "realista",
      taxaCdiAnual: taxaCdiEfetiva,
      prazoMeses: input.prazoMaxMeses,
    });
    const aumentoAporteNecessario = Math.max(0, aporteNecessario - input.aporteMensalTotal);

    // 2. Em quantos meses a meta seria atingida com o aporte atual
    const simSemPrazo = simular({ ...input, cenario, prazoMaxMeses: 600, mesesExtrasAposMeta: 0, pularSugestoes: true });
    const novoPrazoNecessarioMeses = simSemPrazo.mesAtingiuMeta ?? 600;

    // 3. Qual valor de imóvel se encaixa no prazo + aporte atual
    // Busca binária: diminui valorImovel até que a meta seja atingida no prazo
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

function monthKey(value: string | Date): string {
  if (value instanceof Date) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`;
  }
  return value.slice(0, 7);
}

// Diferença em meses (arredondando) entre duas datas ISO (YYYY-MM-DD).
export function mesesEntre(inicioISO: string, fimISO: string): number {
  const [inicioAno, inicioMes] = inicioISO.split("-").map(Number);
  const [fimAno, fimMes] = fimISO.split("-").map(Number);
  if (!inicioAno || !inicioMes || !fimAno || !fimMes) return 1;

  const m = (fimAno - inicioAno) * 12 + (fimMes - inicioMes);
  return Math.max(1, m);
}

// Calcula em quantos meses o usuário atinge a meta dado o aporte total.
export function mesesParaMeta(input: Omit<SimInput, "prazoMaxMeses">): number | null {
  const r = simular({ ...input, prazoMaxMeses: 600, mesesExtrasAposMeta: 0, pularSugestoes: true });
  return r.mesAtingiuMeta ?? null;
}

// Calcula o aporte mensal necessário para atingir a meta em N meses (busca binária).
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
