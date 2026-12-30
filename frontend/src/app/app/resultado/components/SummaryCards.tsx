"use client";

import React from "react";
import { BackendDetalheMensal, SimulacaoSummary } from "@/types/simulacao";
import { StatCard } from "@/components/ui/StatCard";
import { Card } from "@/components/ui/card";
import { CalendarCheck, CalendarDays, Clock, Target, TrendingUp } from "lucide-react";
import { formatDate, formatCurrency } from "@/utils/formatters";
import { Currency } from "@/components/ui/Currency";
import { getBrasiliaToday } from "@/utils/dates";

interface SummaryCardsProps {
  summary: SimulacaoSummary | null;
  progressoAtual: number;
  aporteMensalTotal?: number;
  detalhesMensais?: BackendDetalheMensal[];
  mesesConcluidos?: number[];
}

/**
 * Resolve o valor e as props do card "Atinge a meta em" com base na projeção.
 *
 * Casos:
 * - atingiu       → data formatada, variant success
 * - estimativa    → "Estimativa: {data}", variant warning + subtitle
 * - impossivel    → mensagem de revisão, variant muted
 */
function resolveMetaCard(summary: SimulacaoSummary): {
  value: string;
  variant: "success" | "warning" | "muted";
  subtitle?: string;
  icon: React.ReactNode;
} {
  if (summary.atingiuMeta) {
    return {
      value: formatDate(summary.dataPrevistaAlvo),
      variant: "success",
      icon: <CalendarCheck className="w-3.5 h-3.5" />,
    };
  }

  // Sem acúmulo ou sem avanço rumo à meta
  if (
    summary.totalAcumulado <= 0 ||
    (summary.totalNecessario > 0 && summary.falta >= summary.totalNecessario)
  ) {
    return {
      value: "Meta não atingível",
      variant: "muted",
      subtitle: "Considere aumentar aportes, ampliar o prazo ou revisar a rentabilidade.",
      icon: <CalendarCheck className="w-3.5 h-3.5" />,
    };
  }

  // Há acúmulo, mas insuficiente dentro do prazo estipulado
  return {
    value: "Meta não atingida no prazo",
    variant: "warning",
    subtitle:
      summary.falta > 0
        ? `Faltam ${formatCurrency(summary.falta)} ao final do prazo.`
        : "Considere aumentar aportes ou ampliar o prazo.",
    icon: <Clock className="w-3.5 h-3.5" />,
  };
}

export function SummaryCards({
  summary,
  progressoAtual,
  aporteMensalTotal = 0,
  detalhesMensais = [],
  mesesConcluidos = [],
}: SummaryCardsProps) {
  if (!summary) return null;

  const metaCard = resolveMetaCard(summary);
  const valorProgresso = progressoAtual > 0 
    ? progressoAtual 
    : (summary.saldoAtual && summary.saldoAtual > 0 ? summary.saldoAtual : summary.valorJaGuardado);
  const progressPercent = summary.totalNecessario > 0
    ? Math.min(100, (valorProgresso / summary.totalNecessario) * 100)
    : 0;
  const dataHoje = formatDate(getBrasiliaToday().dataStr, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <StatCard
        label="Atinge a meta em"
        value={metaCard.value}
        icon={metaCard.icon}
        variant={metaCard.variant}
        subtitle={metaCard.subtitle}
        className="p-4 sm:p-5 border-border/50"
      />

      <Card className="p-4 sm:p-5 border-border/50 rounded-xl flex flex-col justify-between transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-medium text-muted-foreground">
            <Target className="w-3.5 h-3.5" />
            <span>Progresso atual da meta</span>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-accent/10 text-accent border border-accent/20 whitespace-nowrap">
            <CalendarDays className="w-3 h-3" />
            Hoje · {dataHoje}
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-display text-xl md:text-2xl font-semibold num leading-tight break-words text-foreground">
              {formatCurrency(valorProgresso)}
            </p>
            <p className="text-xs text-muted-foreground num">
              de {formatCurrency(summary.totalNecessario)}
            </p>
          </div>

          <div
            className="relative h-2 w-full bg-secondary rounded-full overflow-hidden"
            role="progressbar"
            aria-label="Progresso atual da meta"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progressPercent)}
          >
            <div
              className="h-full bg-accent rounded-full transition-all duration-700 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-muted-foreground">
            <span>Atualizado hoje</span>
            <span className="text-[10px] uppercase tracking-wider text-accent font-semibold">
              {progressPercent.toFixed(1)}% alcançado
            </span>
          </div>
        </div>
      </Card>

      <Card className="p-4 sm:p-5 border-border/50 rounded-xl flex flex-col justify-between transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md">
        {(() => {
          const falta = Math.max(0, summary.totalNecessario - valorProgresso);
          const excedente = Math.max(0, valorProgresso - summary.totalNecessario);
          const percentualRestante = summary.totalNecessario > 0
            ? Math.max(0, Math.min(100, (falta / summary.totalNecessario) * 100))
            : 0;
          const hojeBr = getBrasiliaToday();
          const dataAlvo = summary.dataPrevistaAlvo ? new Date(summary.dataPrevistaAlvo) : null;
          const mesesRestantes = dataAlvo
            ? Math.max(0, (dataAlvo.getUTCFullYear() - hojeBr.ano) * 12 + (dataAlvo.getUTCMonth() - (hojeBr.mes - 1)))
            : null;

          const ultimoMesConcluido = mesesConcluidos.length > 0 ? Math.max(...mesesConcluidos) : 0;
          const mesAtualKey = `${hojeBr.ano}-${String(hojeBr.mes).padStart(2, "0")}`;
          const linhasFuturas = detalhesMensais.filter((row) => {
            if (row.mes <= 0) return false;
            if (ultimoMesConcluido > 0) return row.mes > ultimoMesConcluido;
            const rowKey = String(row.dataReferencia || "").slice(0, 7);
            return rowKey > mesAtualKey;
          });
          const aportesFuturos = linhasFuturas.reduce(
            (acc, row) => acc + Number(row.aporteMensal || 0) + Number(row.aportesExtras || 0) - Number(row.retiradas || 0),
            0
          );
          const rendimentoFuturo = linhasFuturas.reduce(
            (acc, row) => acc + Number(row.rendimentoLiquido || 0),
            0
          );
          const mediaLinearMensal = mesesRestantes && mesesRestantes > 0 ? falta / mesesRestantes : 0;
          const aporteExibido = aporteMensalTotal > 0 ? aporteMensalTotal : 0;

          return (
            <>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-medium text-muted-foreground">
                  <TrendingUp className="w-3.5 h-3.5 text-accent" />
                  <span>Quanto ainda falta</span>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${
                    falta <= 0
                      ? "bg-success/10 text-success border-success/20"
                      : "bg-secondary/60 text-muted-foreground border-border/60"
                  }`}
                >
                  {falta <= 0 ? "Concluído" : `${percentualRestante.toFixed(1)}% restante`}
                </span>
              </div>

              {falta <= 0 ? (
                <div className="space-y-1">
                  <p className="text-xl md:text-2xl font-display font-semibold text-success">Meta atingida!</p>
                  <p className="text-xs text-muted-foreground">
                    {excedente > 0.005
                      ? <>Você superou a meta em <strong className="text-success num"><Currency value={excedente} /></strong>.</>
                      : "Você já alcançou o valor necessário."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-xl md:text-2xl font-display font-semibold text-foreground num">
                      <Currency value={falta} />
                    </p>
                    {mesesRestantes !== null && (
                      <p className="text-xs text-muted-foreground">
                        {mesesRestantes === 0
                          ? "Menos de 1 mês"
                          : `${mesesRestantes} ${mesesRestantes === 1 ? "mês restante" : "meses restantes"}`}
                      </p>
                    )}
                  </div>

                  {(linhasFuturas.length > 0 || mediaLinearMensal > 0 || aporteExibido > 0) && (
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-2 border-t border-border/40 text-[11px]">
                      {linhasFuturas.length > 0 ? (
                        <>
                          <div className="flex items-center justify-between gap-1 text-muted-foreground">
                            <span>Aportes prev.</span>
                            <span className="font-semibold text-foreground num"><Currency value={aportesFuturos} /></span>
                          </div>
                          <div className="flex items-center justify-between gap-1 text-muted-foreground">
                            <span>Rend. est.</span>
                            <span className="font-semibold text-success num">+<Currency value={rendimentoFuturo} /></span>
                          </div>
                        </>
                      ) : null}
                      {aporteExibido > 0 && (
                        <div className="flex items-center justify-between gap-1 text-muted-foreground">
                          <span>Aporte/mês</span>
                          <span className="font-medium text-foreground num"><Currency value={aporteExibido} /></span>
                        </div>
                      )}
                      {mediaLinearMensal > 0 && (
                        <div className="flex items-center justify-between gap-1 text-muted-foreground">
                          <span>Média s/ juros</span>
                          <span className="font-medium text-foreground num"><Currency value={mediaLinearMensal} /></span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          );
        })()}
      </Card>
    </div>
  );
}
