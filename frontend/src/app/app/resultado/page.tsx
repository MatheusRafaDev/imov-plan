"use client";

import { useRef, useEffect, useMemo } from "react";
import { usePlanLogic } from "@/hooks/usePlanLogic";
import { Card } from "@/components/ui/card";
import { useRouter, usePathname } from "next/navigation";
import { navPorCenario } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import dynamic from "next/dynamic";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ChartSkeleton } from "@/components/ui/ChartSkeleton";
import { TableSkeleton } from "@/components/ui/TableSkeleton";
import { ResultadoPageSkeleton } from "@/components/Skeleton";
import { SummaryCards } from "./components/SummaryCards";
import { ParticipantsCard } from "./components/ParticipantsCard";
import { FinancialSummaryCard } from "./components/FinancialSummaryCard";
import { ContributionComparisonCard } from "./components/ContributionComparisonCard";
import { ExportPlanDropdown } from "@/components/ExportPlanDropdown";

import { 
  extractSimulacaoSummary, 
  extractParticipantesSummary, 
  extractChartData,
  extractSaldoAtual,
} from "@/utils/simulacaoSelectors";

// Lazy load heavy components
const InvestmentChart = dynamic(() => import("./components/InvestmentChart").then(mod => ({ default: mod.InvestmentChart })), {
  loading: () => <ChartSkeleton />,
  ssr: false
});

const TabelaMesAMes = dynamic(() => import("@/components/TabelaMesAMes").then(mod => ({ default: mod.TabelaMesAMes })), {
  loading: () => <TableSkeleton />,
  ssr: false
});

export default function ResultadoPage() {
  const { 
    cenario,
    saveDraft, 
    mesesConcluidos, 
    backendData,
    calculating,
    isDraftLoading,
    progressoAtual,
    progressoAtualPorPessoa,
    saldoPlanejadoAtual,
    saldoPlanejadoAtualPorPessoa,
    pessoas,
  } = usePlanLogic();

  const saldoAtualExibido = useMemo(() => {
    const fromBackend = backendData ? extractSaldoAtual(backendData) : 0;
    return fromBackend > 0 ? fromBackend : progressoAtual;
  }, [backendData, progressoAtual]);

  const router = useRouter();
  const pathname = usePathname();
  const nav = navPorCenario[cenario] ?? navPorCenario.entrada;
  const currentStep = nav.findIndex(n => pathname?.startsWith(n.to)) + 1;
  const totalSteps = nav.length;

  // Save mesesConcluidos to database when it changes
  const isFirstRender = useRef(true);
  const prevMesesRef = useRef<number[]>(mesesConcluidos);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      prevMesesRef.current = mesesConcluidos;
      return;
    }

    const prev = prevMesesRef.current;
    const curr = mesesConcluidos;

    if (prev.length === curr.length && prev.every((v, i) => v === curr[i])) {
      return;
    }

    prevMesesRef.current = curr;
    saveDraft({ mesesConcluidos: curr });
  }, [mesesConcluidos, saveDraft]);

  // Extrair os dados estritamente da API através de seletores, sem refazer os cálculos localmente.
  const summary = extractSimulacaoSummary(backendData || null);
  const participantes = extractParticipantesSummary(backendData || null);
  const chartData = extractChartData(backendData || null);
  const comparativoPorPessoa = useMemo(() => pessoas.map((pessoa) => ({
    id: pessoa.id,
    nome: pessoa.nome || "Participante",
    saldoAtual: Number(progressoAtualPorPessoa[pessoa.id] || 0),
    saldoPlanejado: Number(saldoPlanejadoAtualPorPessoa[pessoa.id] || 0),
  })), [pessoas, progressoAtualPorPessoa, saldoPlanejadoAtualPorPessoa]);
  const mesComMaiorFalha = useMemo(() => {
    if (!backendData) return null;
    const aportePlanejado = backendData.participantesSnapshot.reduce((total, pessoa) => total + Number(pessoa.aporteMensal || 0), 0);
    return backendData.detalhesMensais
      .filter((linha) => linha.mes > 0 && mesesConcluidos.includes(linha.mes))
      .map((linha) => ({ ...linha, falta: aportePlanejado - Number(linha.aporteMensal || 0) }))
      .filter((linha) => linha.falta > 0.005)
      .sort((a, b) => b.falta - a.falta)[0] ?? null;
  }, [backendData, mesesConcluidos]);

  const isLoading = isDraftLoading || (calculating && !summary);

  // Se estiver carregando ou calculando sem dados prévios, exibir o skeleton animado
  if (isLoading) {
    return <ResultadoPageSkeleton />;
  }

  // Se não tem nenhum dado e não está mais carregando, mostrar estado vazio
  if (!summary || !backendData) {
    return (
      <div className="max-w-screen-2xl w-full mx-auto space-y-7 px-4 md:px-6 animate-fade-in-up">
        <div>
          <p className="text-[10px] uppercase tracking-widest text-orange-500 font-medium mb-1">
            Etapa {currentStep > 0 ? currentStep : 4} de {totalSteps}
          </p>
          <h1 className="font-display text-3xl md:text-4xl mb-1.5 font-semibold text-foreground tracking-tight">
            Seu plano em números
          </h1>
          <p className="text-muted-foreground text-sm">
            Preencha as etapas anteriores para ver o resultado ou aguarde o cálculo.
          </p>
        </div>
        <Card className="p-8 text-center border-border/50">
          <p className="text-muted-foreground">Complete as etapas 1 a 3 primeiro.</p>
          <Button onClick={() => router.push("/app/imovel")} className="mt-4">
            Ir para Etapa 1
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-screen-2xl w-full mx-auto space-y-6 min-w-0 max-w-full">
      {/* Header */}
      <div className="relative z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fade-in-up" style={{ animationDelay: "0ms" }}>
        <div>
          <p className="text-[10px] uppercase tracking-widest text-orange-500 font-medium mb-1">
            Etapa {currentStep > 0 ? currentStep : 4} de {totalSteps}
          </p>
          <h1 className="font-display text-3xl md:text-4xl mb-1 font-normal text-foreground tracking-tight">
            Seu plano em números
          </h1>
          <p className="text-muted-foreground text-sm">
            O resultado de tudo o que você preencheu nas etapas anteriores.
          </p>
          <p className="text-muted-foreground text-xs mt-2">
            Simplificação de IR: a alíquota regressiva correspondente ao tempo desde o início do plano é aplicada ao rendimento mensal inteiro, sem controle de lotes individuais.
          </p>
        </div>
        <div className="shrink-0 flex items-center">
          <ExportPlanDropdown label="Baixar Planilha" size="default" />
        </div>
      </div>

      {calculating && (
        <div className="flex items-center justify-center py-4 animate-fade-in">
          <LoadingSpinner size="md" text="Atualizando simulação..." />
        </div>
      )}

      {/* Summary Cards */}
      <div className="animate-fade-in-up w-full min-w-0" style={{ animationDelay: "100ms" }}>
        <SummaryCards summary={summary} progressoAtual={saldoAtualExibido} />
      </div>

      {/* Investment Chart */}
      <div className="animate-fade-in-up w-full min-w-0" style={{ animationDelay: "150ms" }}>
        <InvestmentChart data={chartData} summary={summary} detalhesMensais={backendData.detalhesMensais} />
      </div>

      {/* Financial Summary, Participants & Comparison */}
      <div className="space-y-4 animate-fade-in-up w-full min-w-0" style={{ animationDelay: "200ms" }}>
        <div className="grid lg:grid-cols-2 gap-4">
          <FinancialSummaryCard summary={summary} detalhesMensais={backendData.detalhesMensais} />
          <ParticipantsCard
            participantes={participantes}
            metasPorPessoa={Object.fromEntries(pessoas.map((pessoa) => [pessoa.id, Number(pessoa.meta_individual || 0)]))}
          />
        </div>
        <ContributionComparisonCard
          saldoAtual={saldoAtualExibido}
          saldoPlanejado={saldoPlanejadoAtual}
          participantes={comparativoPorPessoa}
          mesComMaiorFalha={mesComMaiorFalha ? {
            mes: mesComMaiorFalha.mes,
            data: mesComMaiorFalha.dataReferencia,
            valor: mesComMaiorFalha.falta,
          } : null}
        />
      </div>

      {/* Table */}
      <div className="animate-fade-in-up w-full min-w-0 max-w-full" style={{ animationDelay: "250ms" }}>
        {calculating ? <TableSkeleton /> : <TabelaMesAMes allowDailyDetail={true} />}
      </div>
    </div>
  );
}
