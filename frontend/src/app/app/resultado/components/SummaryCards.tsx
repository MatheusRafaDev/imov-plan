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
      />

      <Card className="p-4 sm:p-5 border-border/50 rounded-xl flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Target className="w-4 h-4" />
            <h3 className="font-display text-base font-medium">Progresso atual da meta</h3>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-accent/10 text-accent border border-accent/20 whitespace-nowrap">
            <CalendarDays className="w-3 h-3" />
            Hoje · {dataHoje}
          </span>
        </div>

        <div className="space-y-2.5">
          <div>
            <p className="font-display text-2xl font-semibold num leading-tight break-words text-foreground">
              {formatCurrency(valorProgresso)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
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

      <Card className="p-4 sm:p-5 border-border/50 rounded-xl flex flex-col justify-between">
        <div className="flex items-center gap-2 mb-2.5">
          <TrendingUp className="w-4 h-4 text-accent" />
          <h3 className="font-display text-base font-medium">Quanto ainda falta</h3>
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
                <p className="text-2xl font-display font-medium text-success">Meta atingida!</p>
                <p className="text-xs text-muted-foreground mt-1">Você já alcançou o valor necessário.</p>
              </div>
            );
          }

          return (
            <div>
              <p className="text-2xl font-display font-semibold text-foreground num">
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
