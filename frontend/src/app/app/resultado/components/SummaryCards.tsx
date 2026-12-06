"use client";

import React from "react";
import { SimulacaoSummary } from "@/types/simulacao";
import { StatCard } from "@/components/ui/StatCard";
import { Card } from "@/components/ui/card";
import { CalendarCheck, Clock, Target, Wallet } from "lucide-react";
import { formatDate, formatCurrency } from "@/utils/formatters";
import { Currency } from "@/components/ui/Currency";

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
    ? ((valorProgresso / summary.totalNecessario) * 100).toFixed(1)
    : "0.0";

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <StatCard
        label="Atinge a meta em"
        value={metaCard.value}
        icon={metaCard.icon}
        variant={metaCard.variant}
        subtitle={metaCard.subtitle}
      />

      <StatCard
        label="Progresso atual da meta"
        value={`${formatCurrency(valorProgresso)} de ${formatCurrency(summary.totalNecessario)}`}
        icon={<Target className="w-3.5 h-3.5" />}
        variant="default"
        subtitle={`${progressPercent}% alcançado`}
      />

      <Card className="p-6 border-border/50 rounded-xl">
        <div className="flex items-center gap-2 mb-4">
          <Wallet className="w-5 h-5 text-muted-foreground" />
          <h3 className="font-display text-lg font-medium">Resumo Financeiro</h3>
        </div>

        <div className="space-y-3">
          <div className="flex justify-between items-center py-2 border-b border-border/40">
            <span className="text-muted-foreground text-sm">Total Acumulado</span>
            <span className="font-medium text-primary">
              <Currency value={summary.totalAcumulado} />
            </span>
          </div>

          <div className="flex justify-between items-center py-2 border-b border-border/40">
            <span className="text-muted-foreground text-sm">Total Investido</span>
            <span className="font-medium">
              <Currency value={summary.totalInvestido} />
            </span>
          </div>

          {summary.totalRetirado != null && summary.totalRetirado > 0 && (
            <div className="flex justify-between items-center py-2 border-b border-border/40">
              <span className="text-muted-foreground text-sm">Total Retirado</span>
              <span className="font-medium text-destructive">
                -<Currency value={summary.totalRetirado} />
              </span>
            </div>
          )}

          <div className="flex justify-between items-center py-2">
            <span className="text-muted-foreground text-sm">Lucro Líquido</span>
            <span className="font-medium text-success">
              +<Currency value={summary.lucroLiquido} />
            </span>
          </div>
        </div>
      </Card>
    </div>
  );
}
