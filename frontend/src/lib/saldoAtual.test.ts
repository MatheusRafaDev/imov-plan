import { describe, expect, it } from "vitest";
import type { BackendSimulacaoResult } from "@/types/simulacao";
import type { Pessoa } from "@/context/PlanContext";
import { calcularSaldoAtual, calcularSaldoPlanejadoAtual } from "./saldoAtual";

function createResult(): BackendSimulacaoResult {
  return {
    id: "sim-1",
    planejamentoId: "plan-1",
    geradoEm: "2026-05-01",
    origem: "teste",
    versao: 1,
    valorImovel: 500000,
    totalNecessario: 150000,
    valorJaGuardado: 10000,
    aporteMensalTotal: 1000,
    taxaCdiAnual: 10.5,
    percentualCdi: 100,
    mesesParaAtingir: 12,
    dataPrevistaAlvo: "2027-05-01",
    totalInvestido: 11000,
    totalAcumulado: 11000,
    lucroLiquido: 0,
    atingiuMeta: false,
    falta: 139000,
    detalhesMensais: [
      {
        mes: 0,
        dataReferencia: "2026-04-01",
        aporteMensal: 0,
        aportesExtras: 0,
        rendimentoBruto: 0,
        imposto: 0,
        rendimentoLiquido: 0,
        totalAcumulado: 10000,
        participantes: [
          {
            participanteId: "p1",
            nome: "Ana",
            aporteMensal: 0,
            aportesExtras: 0,
            rendimentoLiquido: 0,
            saldo: 10000,
          },
        ],
      },
      {
        mes: 1,
        dataReferencia: "2026-05-01",
        aporteMensal: 1000,
        aportesExtras: 0,
        rendimentoBruto: 100,
        imposto: 20,
        rendimentoLiquido: 80,
        totalAcumulado: 11080,
        participantes: [
          {
            participanteId: "p1",
            nome: "Ana",
            aporteMensal: 1000,
            aportesExtras: 0,
            rendimentoLiquido: 80,
            saldo: 11080,
          },
        ],
      },
    ],
    participantesSnapshot: [
      {
        participanteId: "p1",
        nome: "Ana",
        aporteMensal: 1000,
        valorInicial: 10000,
        sobraMensal: 0,
      },
    ],
  };
}

const pessoas: Pessoa[] = [
  {
    id: "p1",
    nome: "Ana",
    renda_mensal: 5000,
    renda_complementar: 0,
    gastos_mensais: 3000,
    aporte_mensal: 1000,
    diaAporte: 10,
    valorInicial: 10000,
  },
];

describe("calcularSaldoAtual", () => {
  it("usa o tipo real e o dia de aporte da pessoa", () => {
    const poupanca = calcularSaldoAtual({
      result: createResult(),
      pessoas,
      extras: [],
      tipoInvestimento: "poupanca",
      mesesConcluidos: [],
      hoje: { ano: 2026, mes: 5, dia: 15 },
    });
    const cdb = calcularSaldoAtual({
      result: createResult(),
      pessoas,
      extras: [],
      tipoInvestimento: "cdb_100",
      mesesConcluidos: [],
      hoje: { ano: 2026, mes: 5, dia: 15 },
    });

    expect(poupanca.saldoTotal).toBeLessThan(cdb.saldoTotal);
    expect(poupanca.saldoPorPessoa.p1).toBeLessThan(cdb.saldoPorPessoa.p1);
  });

  it("retorna o saldo inicial antes do início e o último fechamento depois do fim", () => {
    const antes = calcularSaldoAtual({
      result: createResult(),
      pessoas,
      extras: [],
      tipoInvestimento: "cdb_100",
      mesesConcluidos: [],
      hoje: { ano: 2026, mes: 3, dia: 15 },
    });
    const depois = calcularSaldoAtual({
      result: createResult(),
      pessoas,
      extras: [],
      tipoInvestimento: "cdb_100",
      mesesConcluidos: [],
      hoje: { ano: 2026, mes: 6, dia: 15 },
    });

    expect(antes.saldoTotal).toBe(10000);
    expect(depois.saldoTotal).toBe(11080);
  });

  it("mantem saldo diario de hoje quando apenas o mes civil atual foi marcado como concluido", () => {
    const semConcluir = calcularSaldoAtual({
      result: createResult(),
      pessoas,
      extras: [],
      tipoInvestimento: "cdb_100",
      mesesConcluidos: [],
      hoje: { ano: 2026, mes: 5, dia: 15 },
    });
    const comMesAtualConcluido = calcularSaldoAtual({
      result: createResult(),
      pessoas,
      extras: [],
      tipoInvestimento: "cdb_100",
      mesesConcluidos: [1],
      hoje: { ano: 2026, mes: 5, dia: 15 },
    });

    expect(comMesAtualConcluido.saldoTotal).toBeCloseTo(semConcluir.saldoTotal, 6);
    expect(comMesAtualConcluido.saldoPorPessoa.p1).toBeCloseTo(semConcluir.saldoPorPessoa.p1, 6);
  });

  it("prevalece o ultimo mes concluido quando o usuario concluiu alem do mes atual", () => {
    const base = createResult();
    base.detalhesMensais!.push({
      mes: 2,
      dataReferencia: "2026-06-01",
      aporteMensal: 1000,
      aportesExtras: 0,
      rendimentoBruto: 120,
      imposto: 20,
      rendimentoLiquido: 100,
      totalAcumulado: 12180,
      participantes: [
        {
          participanteId: "p1",
          nome: "Ana",
          aporteMensal: 1000,
          aportesExtras: 0,
          rendimentoLiquido: 100,
          saldo: 12180,
        },
      ],
    });

    const resultado = calcularSaldoAtual({
      result: base,
      pessoas,
      extras: [],
      tipoInvestimento: "cdb_100",
      mesesConcluidos: [1, 2],
      hoje: { ano: 2026, mes: 5, dia: 15 },
    });

    expect(resultado.saldoTotal).toBe(12180);
    expect(resultado.saldoPorPessoa.p1).toBe(12180);
  });
});

describe("calcularSaldoPlanejadoAtual", () => {
  it("recalcula o saldo de hoje usando o aporte mensal planejado", () => {
    const resultadoAtual = createResult();
    resultadoAtual.detalhesMensais![1].aporteMensal = 500;
    resultadoAtual.detalhesMensais![1].totalAcumulado = 10540;
    resultadoAtual.detalhesMensais![1].participantes![0].aporteMensal = 500;
    resultadoAtual.detalhesMensais![1].participantes![0].saldo = 10540;

    const resultado = calcularSaldoPlanejadoAtual({
      result: resultadoAtual,
      pessoas,
      extras: [],
      tipoInvestimento: "cdb_100",
      hoje: { ano: 2026, mes: 5, dia: 15 },
    });

    expect(resultado.saldoTotal).toBeCloseTo(11032.2915, 4);
    expect(resultado.saldoPorPessoa.p1).toBeCloseTo(11032.2915, 4);
  });
});
