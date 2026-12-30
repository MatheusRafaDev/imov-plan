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
