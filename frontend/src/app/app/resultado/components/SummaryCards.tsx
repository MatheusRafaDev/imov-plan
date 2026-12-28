"use client";

import React from "react";
import { SimulacaoSummary } from "@/types/simulacao";
import { StatCard } from "@/components/ui/StatCard";
import { Card } from "@/components/ui/card";
import { CalendarCheck, CalendarDays, Clock, Target, TrendingUp } from "lucide-react";
import { formatDate, formatCurrency } from "@/utils/formatters";
import { Currency } from "@/components/ui/Currency";
import { getBrasiliaToday } from "@/utils/dates";

interface SummaryCardsProps {
  summary: SimulacaoSummary | null;
  progressoAtual: number;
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

export function SummaryCards({ summary, progressoAtual }: SummaryCardsProps) {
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

      <Card className="p-4 sm:p-5 border-border/50 rounded-xl flex flex-col justify-center transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-medium text-muted-foreground mb-2">
          <TrendingUp className="w-3.5 h-3.5 text-accent" />
          <span>Quanto ainda falta</span>
        </div>

        {(() => {
          const falta = Math.max(0, summary.totalNecessario - valorProgresso);
          const hojeBr = getBrasiliaToday();
          const dataAlvo = summary.dataPrevistaAlvo ? new Date(summary.dataPrevistaAlvo) : null;
          const mesesRestantes = dataAlvo
            ? Math.max(0, (dataAlvo.getUTCFullYear() - hojeBr.ano) * 12 + (dataAlvo.getUTCMonth() - (hojeBr.mes - 1)))
            : null;

          if (falta <= 0) {
            return (
              <div>
                <p className="text-xl md:text-2xl font-display font-semibold text-success">Meta atingida!</p>
                <p className="text-xs text-muted-foreground mt-1">Você já alcançou o valor necessário.</p>
              </div>
            );
          }

          return (
            <div>
              <p className="text-xl md:text-2xl font-display font-semibold text-foreground num">
                <Currency value={falta} />
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {mesesRestantes !== null
                  ? mesesRestantes === 0
                    ? "Menos de 1 mês restante"
                    : `${mesesRestantes} ${mesesRestantes === 1 ? "mês restante" : "meses restantes"}`
                  : `para atingir ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(summary.totalNecessario)}`}
              </p>
            </div>
          );
        })()}
      </Card>
    </div>
  );
}
