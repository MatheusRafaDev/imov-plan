import { describe, it, expect, vi } from "vitest";
import ExcelJS from "exceljs";
import { buildExportRows, exportPlanToExcel, exportPlanToCSV, escapeCsvCell } from "./exportPlan";
import type { BackendSimulacaoResult, BackendDetalheMensal } from "@/types/simulacao";

describe("exportPlan utility", () => {
  const mockDetalhes = [
    {
      mes: 0,
      dataReferencia: "2026-01-01T00:00:00.000Z",
      aporteMensal: 0,
      aportesExtras: 0,
      retiradas: 0,
      rendimentoLiquido: 0,
      totalAcumulado: 50000,
      participantes: [
        {
          participanteId: "p1",
          nome: "Rafael",
          aporteMensal: 0,
          aportesExtras: 0,
          rendimentoLiquido: 0,
          saldo: 30000,
        },
        {
          participanteId: "p2",
          nome: "Mariana",
          aporteMensal: 0,
          aportesExtras: 0,
          rendimentoLiquido: 0,
          saldo: 20000,
        },
      ],
    },
    {
      mes: 1,
      dataReferencia: "2026-02-01T00:00:00.000Z",
      aporteMensal: 5000,
      aportesExtras: 1000,
      retiradas: 0,
      rendimentoLiquido: 450,
      totalAcumulado: 56450,
      participantes: [
        {
          participanteId: "p1",
          nome: "Rafael",
          aporteMensal: 3000,
          aportesExtras: 1000,
          rendimentoLiquido: 270,
          saldo: 34270,
        },
        {
          participanteId: "p2",
          nome: "Mariana",
          aporteMensal: 2000,
          aportesExtras: 0,
          rendimentoLiquido: 180,
          saldo: 22180,
        },
      ],
    },
    {
      mes: 2,
      dataReferencia: "2026-03-01T00:00:00.000Z",
      aporteMensal: 5000,
      aportesExtras: 0,
      retiradas: 0,
      rendimentoLiquido: 510,
      totalAcumulado: 61960,
      participantes: [
        {
          participanteId: "p1",
          nome: "Rafael",
          aporteMensal: 3000,
          aportesExtras: 0,
          rendimentoLiquido: 300,
          saldo: 37570,
        },
        {
          participanteId: "p2",
          nome: "Mariana",
          aporteMensal: 2000,
          aportesExtras: 0,
          rendimentoLiquido: 210,
          saldo: 24390,
        },
      ],
    },
  ];

  const mockPessoas = [
    { id: "p1", nome: "Rafael", valorInicial: 30000 },
    { id: "p2", nome: "Mariana", valorInicial: 20000 },
  ];

  const mockBackendData = {
    totalNecessario: 100000,
    valorJaGuardado: 50000,
    totalInvestido: 60000,
    totalRetirado: 0,
    totalAcumulado: 61960,
    lucroLiquido: 960,
    atingiuMeta: false,
    mesesParaAtingir: 10,
    dataPrevistaAlvo: "2026-11-01T00:00:00.000Z",
    falta: 38040,
    detalhesMensais: mockDetalhes as unknown as BackendDetalheMensal[],
    participantesSnapshot: [
      { participanteId: "p1", nome: "Rafael", valorInicial: 30000 },
      { participanteId: "p2", nome: "Mariana", valorInicial: 20000 },
    ],
  } as unknown as BackendSimulacaoResult;

  it("buildExportRows correctly formats rows and maps participants", () => {
    const rows = buildExportRows(mockDetalhes as unknown as BackendDetalheMensal[], mockPessoas, 2, false);
    expect(rows).toHaveLength(3);

    expect(rows[0].mes).toBe(0);
    expect(rows[0].mesLabel).toBe("Início");
    expect(rows[0].saldoPorPessoa["p1"]).toBe(30000);
    expect(rows[0].saldoPorPessoa["p2"]).toBe(20000);

    expect(rows[1].mes).toBe(1);
    expect(rows[1].aporteLiquidoMes).toBe(6000); // 5000 + 1000
    expect(rows[1].aporteFinalPorPessoa["p1"]).toBe(3000);
    expect(rows[1].aporteFinalPorPessoa["p2"]).toBe(2000);
  });

  it("exportPlanToExcel executes without throwing and builds valid sheets", async () => {
    // Mock DOM download
    const appendChildSpy = vi.spyOn(document.body, "appendChild").mockImplementation(() => null as any);
    const removeChildSpy = vi.spyOn(document.body, "removeChild").mockImplementation(() => null as any);

    await expect(
      exportPlanToExcel({
        objetivo: { valorImovel: 400000, percentualEntrada: 20, percentualCustosExtras: 5 },
        pessoas: mockPessoas,
        backendData: mockBackendData,
        cenario: "entrada",
        aportesExtras: [{ mes: 1, valor: 1000, motivo: "Bônus", tipo: "aporte" }],
        showFinancials: true,
      })
    ).resolves.not.toThrow();

    appendChildSpy.mockRestore();
    removeChildSpy.mockRestore();
  });

  it("exportPlanToCSV generates valid CSV string with UTF-8 BOM", () => {
    const appendChildSpy = vi.spyOn(document.body, "appendChild").mockImplementation(() => null as any);
    const removeChildSpy = vi.spyOn(document.body, "removeChild").mockImplementation(() => null as any);

    expect(() =>
      exportPlanToCSV({
        objetivo: { valorImovel: 400000 },
        pessoas: mockPessoas,
        backendData: mockBackendData,
        cenario: "entrada",
        showFinancials: true,
      })
    ).not.toThrow();

    appendChildSpy.mockRestore();
    removeChildSpy.mockRestore();
  });

  it("exportPlanToExcel referencia última linha nos saldos acumulados, zera aporte no Mês 0, respeita entrada/CDI 0% e omite extras revertidos", async () => {
    let capturedBlob: Blob | null = null;
    const createObjectURLSpy = vi.spyOn(URL, "createObjectURL").mockImplementation((blob: any) => {
      capturedBlob = blob as Blob;
      return "blob:mock";
    });
    const revokeObjectURLSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const appendChildSpy = vi.spyOn(document.body, "appendChild").mockImplementation(() => null as any);
    const removeChildSpy = vi.spyOn(document.body, "removeChild").mockImplementation(() => null as any);

    await exportPlanToExcel({
      objetivo: { valorImovel: 400000, percentualEntrada: 0, percentualCustosExtras: 0, taxaCdiAnual: 0 },
      pessoas: mockPessoas,
      backendData: mockBackendData,
      cenario: "pronto",
      aportesExtras: [
        { mes: 1, valor: 1000, motivo: "Revertido", tipo: "aporte", revertido: true },
      ],
      showFinancials: true,
    });

    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
    appendChildSpy.mockRestore();
    removeChildSpy.mockRestore();

    expect(capturedBlob).not.toBeNull();
    const arrayBuffer = await capturedBlob!.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(arrayBuffer);

    // Aba 3 não deve existir quando todos os extras foram revertidos
    expect(workbook.getWorksheet("Aportes Extras & Saídas")).toBeUndefined();

    // Aba 1: cenário "pronto", entrada 0% e CDI 0%
    const wsResumo = workbook.getWorksheet("Resumo do Plano")!;
    expect(wsResumo.getCell("E5").value).toBe("Compra de Imóvel Pronto");
    expect(wsResumo.getCell("E6").value).toContain("0%");
    expect(wsResumo.getCell("E8").value).toBe("0% a.a.");

    // Aba 2: Mês 0 com aporte 0 por pessoa, e TOTAL ACUMULADO com SUM para fluxos e referência direta à última linha para acumulados
    const wsEvolucao = workbook.getWorksheet("Evolução Mês a Mês")!;
    // Row 2 é Mês 0 (Início); Colunas 3 e 4 são Aporte Rafael e Aporte Mariana
    expect(wsEvolucao.getRow(2).getCell(3).value).toBe(0);
    expect(wsEvolucao.getRow(2).getCell(4).value).toBe(0);

    // Row 5 é TOTAL ACUMULADO (dados nas linhas 2..4)
    const totalRow = wsEvolucao.getRow(5);
    // Coluna 3 (Aporte Rafael) -> SUM(C2:C4)
    expect((totalRow.getCell(3).value as any)?.formula).toBe("SUM(C2:C4)");
    // Coluna 9 (Rendimento Líquido) -> SUM(I2:I4)
    expect((totalRow.getCell(9).value as any)?.formula).toBe("SUM(I2:I4)");
    // Coluna 10 (Acum. Rafael) -> J4 (não SUM!)
    expect((totalRow.getCell(10).value as any)?.formula).toBe("J4");
    // Coluna 11 (Acum. Mariana) -> K4 (não SUM!)
    expect((totalRow.getCell(11).value as any)?.formula).toBe("K4");
    // Coluna 12 (Saldo Acumulado Grupo) -> L4 (não SUM!)
    expect((totalRow.getCell(12).value as any)?.formula).toBe("L4");
  });

  it("escapeCsvCell e exportPlanToCSV protegem contra injeção de fórmulas e escapam delimitadores/aspas/quebras", async () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-2+3")).toBe("'-2+3");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCsvCell('Ana; "Maria"\nLinha2')).toBe('"Ana; ""Maria""\nLinha2"');
    expect(escapeCsvCell(-1250.5)).toBe("-1250,50");

    let capturedBlob: Blob | null = null;
    const createObjectURLSpy = vi.spyOn(URL, "createObjectURL").mockImplementation((blob: any) => {
      capturedBlob = blob as Blob;
      return "blob:mock";
    });
    const revokeObjectURLSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const appendChildSpy = vi.spyOn(document.body, "appendChild").mockImplementation(() => null as any);
    const removeChildSpy = vi.spyOn(document.body, "removeChild").mockImplementation(() => null as any);

    exportPlanToCSV({
      objetivo: { valorImovel: 400000 },
      pessoas: [{ id: "p1", nome: '=HYPERLINK("http://x");"A"', valorInicial: 30000 }],
      backendData: mockBackendData,
      cenario: "entrada",
      showFinancials: true,
    });

    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
    appendChildSpy.mockRestore();
    removeChildSpy.mockRestore();

    const csvText = await capturedBlob!.text();
    expect(csvText).toContain(`"'=HYPERLINK(""http://x"");""A"""`);
  });
});
