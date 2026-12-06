import { describe, it, expect, vi, afterEach } from "vitest";
import { extractSaldoAtual, extractSimulacaoSummary, extractChartData } from "./simulacaoSelectors";
import { BackendSimulacaoResult } from "@/types/simulacao";
import { getBrasiliaToday } from "./dates";

describe("simulacaoSelectors - extractSaldoAtual", () => {
  it("deve retornar 0 quando result for nulo", () => {
    expect(extractSaldoAtual(null)).toBe(0);
  });

  it("deve retornar valorJaGuardado quando não houver detalhes mensais", () => {
    const sim: BackendSimulacaoResult = {
      id: "1",
      planejamentoId: "p1",
      geradoEm: "2026-10-01T00:00:00Z",
      origem: "teste",
      versao: 1,
      valorImovel: 250000,
      totalNecessario: 53750,
      valorJaGuardado: 42500,
      aporteMensalTotal: 3070,
      taxaCdiAnual: 10.5,
      percentualCdi: 100,
      mesesParaAtingir: 4,
      dataPrevistaAlvo: "2027-02-01",
      totalInvestido: 75230,
      totalAcumulado: 79287.92,
      lucroLiquido: 4057.92,
      atingiuMeta: true,
      falta: 0,
      detalhesMensais: [],
      participantesSnapshot: [],
    };

    expect(extractSaldoAtual(sim)).toBe(42500);
  });

  it("deve calcular o saldo do dia corrente quando o mês atual estiver presente nos detalhes mensais", () => {
    const { ano, mes } = getBrasiliaToday();
    const dataRefAtual = `${ano}-${String(mes).padStart(2, "0")}-01`;

    const sim: BackendSimulacaoResult = {
      id: "1",
      planejamentoId: "p1",
      geradoEm: "2026-10-01T00:00:00Z",
      origem: "teste",
      versao: 1,
      valorImovel: 250000,
      totalNecessario: 53750,
      valorJaGuardado: 42500,
      aporteMensalTotal: 3070,
      taxaCdiAnual: 10.5,
      percentualCdi: 100,
      mesesParaAtingir: 4,
      dataPrevistaAlvo: "2027-02-01",
      totalInvestido: 75230,
      totalAcumulado: 79287.92,
      lucroLiquido: 4057.92,
      atingiuMeta: true,
      falta: 0,
      detalhesMensais: [
        {
          mes: 0,
          dataReferencia: dataRefAtual,
          aporteMensal: 0,
          aportesExtras: 0,
          rendimentoBruto: 0,
          imposto: 0,
          rendimentoLiquido: 0,
          totalAcumulado: 42500,
          participantes: [
            {
              participanteId: "part1",
              nome: "Rafael",
              aporteMensal: 1535,
              aportesExtras: 0,
              rendimentoLiquido: 0,
              saldo: 25000,
            },
            {
              participanteId: "part2",
              nome: "Maria",
              aporteMensal: 1535,
              aportesExtras: 0,
              rendimentoLiquido: 0,
              saldo: 17500,
            },
          ],
        },
        {
          mes: 1,
          dataReferencia: dataRefAtual,
          aporteMensal: 3070,
          aportesExtras: 0,
          rendimentoBruto: 350,
          imposto: 0,
          rendimentoLiquido: 350,
          totalAcumulado: 45920,
          participantes: [
            {
              participanteId: "part1",
              nome: "Rafael",
              aporteMensal: 1535,
              aportesExtras: 0,
              rendimentoLiquido: 175,
              saldo: 26710,
            },
            {
              participanteId: "part2",
              nome: "Maria",
              aporteMensal: 1535,
              aportesExtras: 0,
              rendimentoLiquido: 175,
              saldo: 19210,
            },
          ],
        },
      ],
      participantesSnapshot: [
        {
          participanteId: "part1",
          nome: "Rafael",
          aporteMensal: 1535,
          valorInicial: 25000,
          sobraMensal: 2000,
        },
        {
          participanteId: "part2",
          nome: "Maria",
          aporteMensal: 1535,
          valorInicial: 17500,
          sobraMensal: 2000,
        },
      ],
    };

    const saldoAtual = extractSaldoAtual(sim);
    // O saldo do dia deve ser maior que o saldo inicial de 42500 (pois já teve aportes e rendimento até hoje)
    expect(saldoAtual).toBeGreaterThan(42500);
    // E deve ser menor ou igual ao fechamento do mês (45920)
    expect(saldoAtual).toBeLessThanOrEqual(45920);

    const summary = extractSimulacaoSummary(sim);
    expect(summary?.saldoAtual).toBe(saldoAtual);
  });
});

describe("simulacaoSelectors - extractChartData e retiradas", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("contabiliza aportesExtras e retiradas no Mês 0 e subtrai retiradas nos meses seguintes", () => {
    const sim: BackendSimulacaoResult = {
      id: "1",
      planejamentoId: "p1",
      geradoEm: "2026-01-01T00:00:00Z",
      origem: "teste",
      versao: 1,
      valorImovel: 300000,
      totalNecessario: 75000,
      valorJaGuardado: 20000,
      aporteMensalTotal: 2000,
      taxaCdiAnual: 10.5,
      percentualCdi: 100,
      mesesParaAtingir: 24,
      dataPrevistaAlvo: "2028-01-01",
      totalInvestido: 21500,
      totalRetirado: 3500,
      totalAcumulado: 22000,
      lucroLiquido: 500,
      atingiuMeta: false,
      falta: 53000,
      detalhesMensais: [
        {
          mes: 0,
          dataReferencia: "2026-01-01",
          aporteMensal: 0,
          aportesExtras: 1500,
          retiradas: 500,
          rendimentoBruto: 0,
          imposto: 0,
          rendimentoLiquido: 0,
          totalAcumulado: 21000,
          participantes: [],
        },
        {
          mes: 1,
          dataReferencia: "2026-02-01",
          aporteMensal: 2000,
          aportesExtras: 1000,
          retiradas: 3000,
          rendimentoBruto: 100,
          imposto: 20,
          rendimentoLiquido: 80,
          totalAcumulado: 21080,
          participantes: [],
        },
      ],
      participantesSnapshot: [],
    };

    const chart = extractChartData(sim);
    expect(chart).toHaveLength(2);
    // Mês 0: 20000 + 1500 - 500 = 21000
    expect(chart[0].investido).toBe(21000);
    // Mês 1: 21000 + 2000 + 1000 - 3000 = 21000
    expect(chart[1].investido).toBe(21000);
  });

  it("extractSaldoAtual trata retiradas com tipo retirada e valor positivo", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-15T15:00:00Z"));

    const sim: BackendSimulacaoResult = {
      id: "1",
      planejamentoId: "p1",
      geradoEm: "2026-05-01T00:00:00Z",
      origem: "teste",
      versao: 1,
      valorImovel: 300000,
      totalNecessario: 75000,
      valorJaGuardado: 50000,
      aporteMensalTotal: 0,
      taxaCdiAnual: 0,
      percentualCdi: 100,
      mesesParaAtingir: 12,
      dataPrevistaAlvo: "2027-05-01",
      totalInvestido: 40000,
      totalRetirado: 10000,
      totalAcumulado: 40000,
      lucroLiquido: 0,
      atingiuMeta: false,
      falta: 35000,
      detalhesMensais: [
        {
          mes: 0,
          dataReferencia: "2026-04-01",
          aporteMensal: 0,
          aportesExtras: 0,
          retiradas: 0,
          rendimentoBruto: 0,
          imposto: 0,
          rendimentoLiquido: 0,
          totalAcumulado: 50000,
          participantes: [],
        },
        {
          mes: 1,
          dataReferencia: "2026-05-01",
          aporteMensal: 0,
          aportesExtras: 0,
          retiradas: 10000,
          rendimentoBruto: 0,
          imposto: 0,
          rendimentoLiquido: 0,
          totalAcumulado: 40000,
          participantes: [],
        },
      ],
      participantesSnapshot: [],
    };

    expect(extractSaldoAtual(sim)).toBe(40000);
  });
});
