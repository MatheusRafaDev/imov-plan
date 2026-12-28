import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePlanLogic } from "./usePlanLogic";
import { formatarDataCheckpoint } from "./usePlanDraft";
import { usePlanStore } from "@/store/usePlanStore";
import api from "@/lib/api";
import { extractSaldoAtual } from "@/utils/simulacaoSelectors";

vi.mock("@/lib/api", () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: null, status: 204 }),
    put: vi.fn().mockResolvedValue({ data: null, status: 200 }),
    post: vi.fn().mockResolvedValue({ data: { id: "draft-123" }, status: 200 }),
  },
}));

vi.mock("@/services/SimulacaoService", () => ({
  SimulacaoService: {
    getUltimaSimulacao: vi.fn().mockResolvedValue(null),
    calcularSimulacao: vi.fn().mockResolvedValue(null),
  },
}));

describe("usePlanLogic - progressoAtual, salvamento e integração", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.get).mockResolvedValue({ data: null, status: 204 } as any);
    vi.mocked(api.put).mockResolvedValue({ data: null, status: 200 } as any);
    vi.mocked(api.post).mockResolvedValue({ data: { id: "draft-123" }, status: 200 } as any);
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    usePlanStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  it("não deve calcular rendimento CDI nem aplicar aporte na conta no primeiro mês ou na criação de novo imóvel", () => {
    usePlanStore.getState().setPlanoId("plano-novo-123");
    usePlanStore.getState().setObjetivo({
      valorImovel: 500000,
      percentualEntrada: 20,
      percentualCustosExtras: 5,
      valorJaGuardado: 50000,
      prazoMaxMeses: 36,
      taxaCdiAnual: 10.5,
      tipoInvestimento: "cdb_100",
    });
    usePlanStore.getState().setPessoas([
      {
        id: "pessoa-joao",
        nome: "Joao silva",
        renda_mensal: 6000,
        renda_complementar: 0,
        gastos_mensais: 4000,
        aporte_mensal: 2000,
        diaAporte: 1,
        valorInicial: 50000,
        valorAtual: 50000,
      },
    ]);
    usePlanStore.getState().setMesesConcluidos([]);

    const { result } = renderHook(() => usePlanLogic(), { wrapper });

    expect(result.current.progressoAtual).toBe(50000);
    expect(result.current.progressoAtualPorPessoa["pessoa-joao"]).toBe(50000);
  });

  it("deve somar o saldo base das pessoas sem inflar com rendimento quando nenhum mês foi concluído", () => {
    usePlanStore.getState().setPlanoId("plano-casal-123");
    usePlanStore.getState().setObjetivo({
      valorImovel: 600000,
      percentualEntrada: 20,
      percentualCustosExtras: 5,
      valorJaGuardado: 70000,
      prazoMaxMeses: 24,
    });
    usePlanStore.getState().setPessoas([
      {
        id: "p1",
        nome: "Pessoa 1",
        renda_mensal: 5000,
        renda_complementar: 0,
        gastos_mensais: 3000,
        aporte_mensal: 2000,
        diaAporte: 1,
        valorInicial: 40000,
        valorAtual: 40000,
      },
      {
        id: "p2",
        nome: "Pessoa 2",
        renda_mensal: 4000,
        renda_complementar: 0,
        gastos_mensais: 2500,
        aporte_mensal: 1500,
        diaAporte: 5,
        valorInicial: 30000,
        valorAtual: 30000,
      },
    ]);
    usePlanStore.getState().setMesesConcluidos([]);

    const { result } = renderHook(() => usePlanLogic(), { wrapper });

    expect(result.current.progressoAtual).toBe(70000);
    expect(result.current.progressoAtualPorPessoa["p1"]).toBe(40000);
    expect(result.current.progressoAtualPorPessoa["p2"]).toBe(30000);
  });

  it("deve calcular o progresso atual com base no dia de hoje da evolução diária quando existe simulação", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-15T15:00:00Z"));

    const { SimulacaoService } = await import("@/services/SimulacaoService");
    const dataRefAtual = "2026-05-01";

    const mockSim = {
      planoId: "plano-ativo-123",
      totalNecessario: 53750,
      valorJaGuardado: 42500,
      prazoMaxMeses: 36,
      taxaCdiAnual: 10.5,
      percentualCdi: 100,
      mesesParaAtingir: 4,
      atingiuMeta: false,
      detalhesMensais: [
        {
          mes: 0,
          dataReferencia: "2026-04-01",
          aporteMensal: 0,
          totalAcumulado: 42500,
          participantes: [
            { participanteId: "part1", nome: "Rafael", aporteMensal: 1535, saldo: 25000 },
            { participanteId: "part2", nome: "Maria", aporteMensal: 1535, saldo: 17500 },
          ],
        },
        {
          mes: 1,
          dataReferencia: dataRefAtual,
          aporteMensal: 3070,
          totalAcumulado: 45920,
          participantes: [
            { participanteId: "part1", nome: "Rafael", aporteMensal: 1535, saldo: 26710 },
            { participanteId: "part2", nome: "Maria", aporteMensal: 1535, saldo: 19210 },
          ],
        },
      ],
      participantesSnapshot: [
        { participanteId: "part1", nome: "Rafael", aporteMensal: 1535, valorInicial: 25000 },
        { participanteId: "part2", nome: "Maria", aporteMensal: 1535, valorInicial: 17500 },
      ],
    };

    vi.mocked(SimulacaoService.getUltimaSimulacao).mockResolvedValue(mockSim as any);
    queryClient.setQueryData(["simulacao", "plano-ativo-123"], mockSim);

    usePlanStore.getState().setPlanoId("plano-ativo-123");
    usePlanStore.getState().setObjetivo({
      valorImovel: 500000,
      valorJaGuardado: 42500,
      taxaCdiAnual: 10.5,
      tipoInvestimento: "cdb_100",
    });
    usePlanStore.getState().setPessoas([
      { id: "part1", nome: "Rafael", renda_mensal: 5000, renda_complementar: 0, gastos_mensais: 2000, aporte_mensal: 1535, diaAporte: 5, valorInicial: 25000 },
      { id: "part2", nome: "Maria", renda_mensal: 5000, renda_complementar: 0, gastos_mensais: 2000, aporte_mensal: 1535, diaAporte: 5, valorInicial: 17500 },
    ]);
    usePlanStore.getState().setMesesConcluidos([]);

    const { result } = renderHook(() => usePlanLogic(), { wrapper });

    expect(result.current.progressoAtual).toBeGreaterThan(42500);
    expect(result.current.progressoAtual).toBeLessThanOrEqual(45920);
    expect(result.current.progressoAtualPorPessoa["part1"]).toBeGreaterThan(25000);
    expect(result.current.progressoAtualPorPessoa["part2"]).toBeGreaterThan(17500);

    const estado = usePlanStore.getState();
    const saldoLista = extractSaldoAtual(
      mockSim as any,
      estado.pessoas,
      estado.aportesExtras,
      estado.objetivo?.tipoInvestimento,
      estado.mesesConcluidos
    );
    expect(result.current.progressoAtual).toBe(saldoLista);
  });

  it("deve usar o último mês da simulação quando hoje é posterior ao fim do plano sem meses concluídos", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-06-15T15:00:00Z"));

    const mockSim = {
      planoId: "plano-finalizado",
      valorJaGuardado: 10000,
      taxaCdiAnual: 10.5,
      percentualCdi: 100,
      detalhesMensais: [
        { mes: 0, dataReferencia: "2026-01-01", aporteMensal: 0, totalAcumulado: 10000, participantes: [{ participanteId: "p1", nome: "Ana", aporteMensal: 0, saldo: 10000 }] },
        { mes: 1, dataReferencia: "2026-02-01", aporteMensal: 5000, totalAcumulado: 15000, participantes: [{ participanteId: "p1", nome: "Ana", aporteMensal: 5000, saldo: 15000 }] },
        { mes: 2, dataReferencia: "2026-03-01", aporteMensal: 5000, totalAcumulado: 20500, participantes: [{ participanteId: "p1", nome: "Ana", aporteMensal: 5000, saldo: 20500 }] },
      ],
    };

    queryClient.setQueryData(["simulacao", "plano-finalizado"], mockSim);
    usePlanStore.getState().setPlanoId("plano-finalizado");
    usePlanStore.getState().setObjetivo({ valorJaGuardado: 10000 });
    usePlanStore.getState().setPessoas([
      { id: "p1", nome: "Ana", renda_mensal: 8000, renda_complementar: 0, gastos_mensais: 3000, aporte_mensal: 5000, valorInicial: 10000 },
    ]);

    const { result } = renderHook(() => usePlanLogic(), { wrapper });

    expect(result.current.progressoAtual).toBe(20500);
    expect(result.current.progressoAtualPorPessoa["p1"]).toBe(20500);
  });

  it("deve refletir redução por retirada no último mês concluído", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-02-15T15:00:00Z"));

    const mockSim = {
      planoId: "plano-retirada",
      valorJaGuardado: 50000,
      taxaCdiAnual: 10.5,
      percentualCdi: 100,
      detalhesMensais: [
        { mes: 0, dataReferencia: "2026-01-01", aporteMensal: 0, totalAcumulado: 50000, participantes: [{ participanteId: "p1", nome: "Ana", aporteMensal: 0, saldo: 50000 }] },
        { mes: 1, dataReferencia: "2026-02-01", aporteMensal: 2000, totalAcumulado: 52000, participantes: [{ participanteId: "p1", nome: "Ana", aporteMensal: 2000, saldo: 52000 }] },
        { mes: 2, dataReferencia: "2026-03-01", aporteMensal: 2000, retiradas: 20000, totalAcumulado: 34000, participantes: [{ participanteId: "p1", nome: "Ana", aporteMensal: 2000, saldo: 34000 }] },
      ],
    };

    queryClient.setQueryData(["simulacao", "plano-retirada"], mockSim);
    usePlanStore.getState().setPlanoId("plano-retirada");
    usePlanStore.getState().setObjetivo({ valorJaGuardado: 50000 });
    usePlanStore.getState().setPessoas([
      { id: "p1", nome: "Ana", renda_mensal: 5000, renda_complementar: 0, gastos_mensais: 3000, aporte_mensal: 2000, valorInicial: 50000 },
    ]);
    usePlanStore.getState().setMesesConcluidos([2]);

    const { result } = renderHook(() => usePlanLogic(), { wrapper });

    expect(result.current.progressoAtual).toBe(34000);
    expect(result.current.progressoAtualPorPessoa["p1"]).toBe(34000);
  });

  it("calcularBackend inclui percentualCustosExtras, tipoInvestimento e pessoaNome no payload", async () => {
    const { SimulacaoService } = await import("@/services/SimulacaoService");
    vi.mocked(SimulacaoService.calcularSimulacao).mockResolvedValue({ id: "sim-1" } as any);

    usePlanStore.getState().setPlanoId("plano-h4");
    usePlanStore.getState().setObjetivo({
      valorImovel: 400000,
      percentualEntrada: 20,
      percentualCustosExtras: 6,
      tipoInvestimento: "lci_lca",
      valorJaGuardado: 20000,
      taxaCdiAnual: 11,
      percentualCdi: 95,
      prazoMaxMeses: 36,
    });
    usePlanStore.getState().setPessoas([
      {
        id: "p1",
        nome: "Carlos",
        renda_mensal: 7000,
        renda_complementar: 0,
        gastos_mensais: 3000,
        aporte_mensal: 2500,
        valorInicial: 20000,
      },
    ]);

    const { result } = renderHook(() => usePlanLogic(), { wrapper });
    await act(async () => {
      await result.current.calcularBackend("plano-h4");
    });

    expect(SimulacaoService.calcularSimulacao).toHaveBeenCalledWith(
      "plano-h4",
      expect.objectContaining({
        percentualCustosExtras: 6,
        tipoInvestimento: "lci_lca",
        aportesMensais: [
          expect.objectContaining({
            pessoaId: "p1",
            pessoaNome: "Carlos",
            valor: 2500,
          }),
        ],
      })
    );
  });

  it("calcularBackend usa o tipo de investimento da pessoa quando o plano não tem tipo definido", async () => {
    const { SimulacaoService } = await import("@/services/SimulacaoService");
    vi.mocked(SimulacaoService.calcularSimulacao).mockResolvedValue({ id: "sim-poupanca" } as any);

    usePlanStore.getState().setPlanoId("plano-poupanca");
    usePlanStore.getState().setObjetivo({
      valorImovel: 250000,
      percentualEntrada: 20,
      percentualCustosExtras: 1.5,
      tipoInvestimento: "",
      valorJaGuardado: 41700,
      prazoMaxMeses: 10,
    });
    usePlanStore.getState().setPessoas([{
      id: "p1",
      nome: "Matheus",
      renda_mensal: 3300,
      renda_complementar: 0,
      gastos_mensais: 1400,
      aporte_mensal: 1900,
      valorInicial: 25700,
      tipoInvestimento: "poupanca",
    }]);

    const { result } = renderHook(() => usePlanLogic(), { wrapper });
    await act(async () => {
      await result.current.calcularBackend("plano-poupanca");
    });

    expect(SimulacaoService.calcularSimulacao).toHaveBeenCalledWith(
      "plano-poupanca",
      expect.objectContaining({ tipoInvestimento: "poupanca" })
    );
  });

  it("não cria checkpoint quando valor atual é apenas a cópia do saldo inicial", async () => {
    const { SimulacaoService } = await import("@/services/SimulacaoService");
    vi.mocked(SimulacaoService.calcularSimulacao).mockResolvedValue({ id: "sim-checkpoint" } as any);

    usePlanStore.getState().setPlanoId("plano-checkpoint");
    usePlanStore.getState().setPessoas([{
      id: "p1", nome: "Matheus", renda_mensal: 0, renda_complementar: 0,
      gastos_mensais: 0, aporte_mensal: 1900, valorInicial: 25700,
      valorAtual: 25700, dataValorAtual: "2026-12-20",
    }]);

    const { result } = renderHook(() => usePlanLogic(), { wrapper });
    await act(async () => { await result.current.calcularBackend("plano-checkpoint"); });

    const payload = vi.mocked(SimulacaoService.calcularSimulacao).mock.calls.at(-1)?.[1];
    expect(payload?.aportesMensais[0]).toMatchObject({ pessoaId: "p1", valor: 1900 });
    expect(payload?.aportesMensais[0]).not.toHaveProperty("valorAtual");
    expect(payload?.aportesMensais[0]).not.toHaveProperty("dataValorAtual");
  });

  it("cria checkpoint quando valor atual diverge do saldo inicial", async () => {
    const { SimulacaoService } = await import("@/services/SimulacaoService");
    vi.mocked(SimulacaoService.calcularSimulacao).mockResolvedValue({ id: "sim-checkpoint" } as any);

    usePlanStore.getState().setPlanoId("plano-checkpoint");
    usePlanStore.getState().setPessoas([{
      id: "p1", nome: "Matheus", renda_mensal: 0, renda_complementar: 0,
      gastos_mensais: 0, aporte_mensal: 1900, valorInicial: 25700,
      valorAtual: 34186, dataValorAtual: "2026-12-20",
    }]);

    const { result } = renderHook(() => usePlanLogic(), { wrapper });
    await act(async () => { await result.current.calcularBackend("plano-checkpoint"); });

    const payload = vi.mocked(SimulacaoService.calcularSimulacao).mock.calls.at(-1)?.[1];
    expect(payload?.aportesMensais[0]).toMatchObject({
      pessoaId: "p1",
      valorAtual: 34186,
      dataValorAtual: "2026-12-20",
    });
  });

  it("calcularBackend formata dataInicio (Date) e datas de aportesExtras como yyyy-MM-dd", async () => {
    const { SimulacaoService } = await import("@/services/SimulacaoService");
    vi.mocked(SimulacaoService.calcularSimulacao).mockResolvedValue({ id: "sim-2" } as any);

    usePlanStore.getState().setPlanoId("plano-date");
    usePlanStore.getState().setObjetivo({
      valorImovel: 300000,
      percentualEntrada: 20,
      percentualCustosExtras: 5,
      tipoInvestimento: "cdb_100",
      valorJaGuardado: 0,
      taxaCdiAnual: 10.5,
      percentualCdi: 100,
      prazoMaxMeses: 10,
      dataInicio: new Date(2026, 8, 1, 12, 0, 0),
    });
    usePlanStore.getState().setPessoas([
      {
        id: "p1",
        nome: "Matheus",
        renda_mensal: 6000,
        renda_complementar: 0,
        gastos_mensais: 2500,
        aporte_mensal: 2470,
        valorInicial: 0,
      },
    ]);
    usePlanStore.getState().setAportesExtras([
      {
        tipo: "aporte",
        data: "2026-12-18T12:00:00.000Z",
        valor: 1800,
        origem: "13º Salário",
        pessoaId: "p1",
        pessoaNome: "Matheus",
      },
    ]);

    const { result } = renderHook(() => usePlanLogic(), { wrapper });
    await act(async () => {
      await result.current.calcularBackend("plano-date");
    });

    expect(SimulacaoService.calcularSimulacao).toHaveBeenCalledWith(
      "plano-date",
      expect.objectContaining({
        dataInicio: "2026-09-01",
        aportesExtras: [
          expect.objectContaining({
            data: "2026-12-18",
            valor: 1800,
            origem: "13º Salário",
            tipo: "aporte",
            pessoaId: "p1",
          }),
        ],
      })
    );
  });

  it("salvarPlano captura planoId antes da fila e preserva dataInicio sem deslocamento UTC", async () => {
    let resolvePut!: () => void;
    vi.mocked(api.put).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePut = () => resolve({ data: null, status: 200 } as any);
        })
    );

    usePlanStore.getState().setPlanoId("plan-A");
    usePlanStore.getState().setObjetivo({
      nomePlano: "Plano A",
      valorImovel: 300000,
      percentualEntrada: 20,
      percentualCustosExtras: 5,
      dataInicio: "2026-04-01" as any,
    });

    const { result } = renderHook(() => usePlanLogic(), { wrapper });

    let savePromise!: Promise<string | null>;
    act(() => {
      savePromise = result.current.salvarPlano();
    });

    // Usuário troca para o Plano B enquanto o salvamento do Plano A está na fila
    act(() => {
      usePlanStore.getState().setPlanoId("plan-B");
    });

    await waitFor(() => {
      expect(typeof resolvePut).toBe("function");
    });

    resolvePut();
    await act(async () => {
      await savePromise;
    });

    expect(api.put).toHaveBeenCalledWith(
      "/plano/draft/plan-A",
      expect.objectContaining({
        objetivo: expect.objectContaining({
          nomePlano: "Plano A",
          dataInicio: "2026-04-01",
        }),
      })
    );
  });

  it("formatarDataCheckpoint extrai YYYY-MM-DD de timestamps ISO completos e preserva null quando vazio", () => {
    expect(formatarDataCheckpoint("2026-04-10T00:00:00.000Z")).toBe("2026-04-10");
    expect(formatarDataCheckpoint("2026-04-10")).toBe("2026-04-10");
    expect(formatarDataCheckpoint(null)).toBeNull();
    expect(formatarDataCheckpoint(undefined)).toBeNull();
    expect(formatarDataCheckpoint("")).toBeNull();
  });

  it("não salva pessoas vazias enquanto o rascunho ainda está carregando", async () => {
    vi.useFakeTimers();
    vi.mocked(api.get).mockImplementation(() => new Promise(() => {}) as any);

    usePlanStore.getState().setPlanoId("plan-loading");
    const { result } = renderHook(() => usePlanLogic(), { wrapper });

    act(() => {
      result.current.saveDraft({ pessoas: [] });
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(api.put).not.toHaveBeenCalled();
  });

  it("usePlanDraft hidrata novamente a store Zustand ao alternar Plano A -> Plano B -> Plano A via cache do React Query", async () => {
    const draftA = {
      id: "plan-A",
      objetivo: { nomePlano: "Casa A", valorImovel: 400000, percentualEntrada: 20, percentualCustosExtras: 5, valorJaGuardado: 10000, taxaCdiAnual: 10.5, percentualCdi: 100, prazoMaxMeses: 24, dataInicio: "2026-04-01" },
      pessoas: [{ id: "pa1", nome: "Alice", renda_mensal: 5000, renda_complementar: 0, gastos_mensais: 2000, aporte_mensal: 2000, valorInicial: 10000 }],
      aportesExtras: [],
      aportesRegularesEditados: {},
      aportesRegularesEditadosPorPessoa: {},
      mesesConcluidos: [],
    };
    const draftB = {
      id: "plan-B",
      objetivo: { nomePlano: "Apto B", valorImovel: 600000, percentualEntrada: 25, percentualCustosExtras: 5, valorJaGuardado: 50000, taxaCdiAnual: 10.5, percentualCdi: 100, prazoMaxMeses: 36, dataInicio: "2026-04-01" },
      pessoas: [{ id: "pb1", nome: "Bruno", renda_mensal: 8000, renda_complementar: 0, gastos_mensais: 3000, aporte_mensal: 4000, valorInicial: 50000 }],
      aportesExtras: [],
      aportesRegularesEditados: {},
      aportesRegularesEditadosPorPessoa: {},
      mesesConcluidos: [],
    };

    queryClient.setQueryData(["planDraft", "plan-A"], draftA);
    queryClient.setQueryData(["planDraft", "plan-B"], draftB);

    usePlanStore.getState().setPlanoId("plan-A");
    const { rerender } = renderHook(() => usePlanLogic(), { wrapper });

    await waitFor(() => {
      expect(usePlanStore.getState().objetivo?.nomePlano).toBe("Casa A");
      expect(usePlanStore.getState().pessoas[0]?.nome).toBe("Alice");
    });

    act(() => {
      usePlanStore.getState().setPlanoId("plan-B");
    });
    rerender();

    await waitFor(() => {
      expect(usePlanStore.getState().objetivo?.nomePlano).toBe("Apto B");
      expect(usePlanStore.getState().pessoas[0]?.nome).toBe("Bruno");
    });

    act(() => {
      usePlanStore.getState().setPlanoId("plan-A");
    });
    rerender();

    await waitFor(() => {
      expect(usePlanStore.getState().objetivo?.nomePlano).toBe("Casa A");
      expect(usePlanStore.getState().pessoas[0]?.nome).toBe("Alice");
    });
  });

  it("salvarPlano com patch parcial enquanto rascunho ainda está carregando não envia pessoas: []", async () => {
    vi.mocked(api.get).mockImplementation(() => new Promise(() => {}) as any);
    vi.mocked(api.put).mockResolvedValue({ data: null, status: 200 } as any);

    usePlanStore.getState().setPlanoId("plan-partial-loading");
    const { result } = renderHook(() => usePlanLogic(), { wrapper });

    await act(async () => {
      await result.current.salvarPlano({
        objetivo: {
          nomePlano: "Casa Nova",
          valorImovel: 500000,
          percentualEntrada: 20,
          percentualCustosExtras: 5,
          dataInicio: "2026-04-01" as any,
        },
      });
    });

    expect(api.put).toHaveBeenCalledWith(
      "/plano/draft/plan-partial-loading",
      expect.not.objectContaining({
        pessoas: expect.anything(),
      })
    );
  });
});
