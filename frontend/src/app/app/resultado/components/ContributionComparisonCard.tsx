"use client";

import { Card } from "@/components/ui/card";
import { Currency } from "@/components/ui/Currency";
import { ArrowDownRight, ArrowUpRight, Equal, Target } from "lucide-react";

interface ContributionComparisonCardProps {
  saldoAtual: number;
  saldoPlanejado: number;
}

export function ContributionComparisonCard({
  saldoAtual,
  saldoPlanejado,
}: ContributionComparisonCardProps) {
  const diferenca = saldoAtual - saldoPlanejado;
  const acima = diferenca > 0.005;
  const abaixo = diferenca < -0.005;
  const Icon = acima ? ArrowUpRight : abaixo ? ArrowDownRight : Equal;
  const cor = acima
    ? "text-success"
    : abaixo
      ? "text-destructive"
      : "text-muted-foreground";

  return (
    <Card className="p-6 border-border/50 rounded-xl">
      <div className="flex items-center gap-2 mb-5">
        <Target className="w-5 h-5 text-muted-foreground" />
        <h3 className="font-display text-lg font-medium">
          Seu saldo hoje x planejamento
        </h3>
      </div>

      <p className="text-sm text-muted-foreground mb-5">
        Compare o saldo atual com o que você teria hoje se tivesse seguido
        exatamente os aportes mensais planejados.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl bg-secondary/40 p-4">
          <p className="text-xs text-muted-foreground mb-1">Saldo atual</p>
          <p className="font-display text-xl font-semibold">
            <Currency value={saldoAtual} />
          </p>
        </div>
        <div className="rounded-xl bg-secondary/40 p-4">
          <p className="text-xs text-muted-foreground mb-1">
            Se tivesse seguido à risca
          </p>
          <p className="font-display text-xl font-semibold">
            <Currency value={saldoPlanejado} />
          </p>
        </div>
      </div>

      <div className={`mt-4 flex items-center gap-2 text-sm font-medium ${cor}`}>
        <Icon className="w-4 h-4 shrink-0" />
        <span>
          {acima
            ? `Você está ${formatCurrency(Math.abs(diferenca))} acima do planejamento.`
            : abaixo
              ? `Você está ${formatCurrency(Math.abs(diferenca))} abaixo do planejamento.`
              : "Você está exatamente no planejamento."}
        </span>
      </div>
    </Card>
  );
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}
