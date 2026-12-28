"use client";

import { SimulacaoSummary } from "@/types/simulacao";
import { Card } from "@/components/ui/card";
import { Wallet } from "lucide-react";
import { Currency } from "@/components/ui/Currency";
import type { BackendDetalheMensal } from "@/types/simulacao";

interface FinancialSummaryCardProps {
  summary: SimulacaoSummary | null;
  detalhesMensais?: BackendDetalheMensal[];
}

export function FinancialSummaryCard({ summary, detalhesMensais = [] }: FinancialSummaryCardProps) {
  if (!summary) return null;

  const totalAportesRegulares = detalhesMensais.reduce((total, mes) => total + Number(mes.aporteMensal || 0), 0);
  const totalExtras = detalhesMensais.reduce((total, mes) => total + Number(mes.aportesExtras || 0), 0);
  const totalRetiradoFinal = detalhesMensais.length > 0
    ? detalhesMensais.reduce((total, mes) => total + Number(mes.retiradas || 0), 0)
    : Number(summary.totalRetirado || 0);
  const rendimentoAcumuladoFinal = detalhesMensais.length > 0
    ? detalhesMensais.reduce((total, mes) => total + Number(mes.rendimentoLiquido || 0), 0)
    : summary.lucroLiquido;
  const totalAcumuladoFinal = detalhesMensais.length > 0
    ? Number(detalhesMensais[detalhesMensais.length - 1].totalAcumulado ?? summary.totalAcumulado)
    : summary.totalAcumulado;

  return (
    <Card className="p-4 sm:p-5 border-border/50 rounded-xl">
      <div className="flex items-center gap-2 mb-2">
        <Wallet className="w-4 h-4 text-muted-foreground" />
        <h3 className="font-display text-base font-medium">Resumo Financeiro</h3>
      </div>

      <p className="mb-3 text-xs text-muted-foreground">Veja como cada entrada compõe o total acumulado.</p>

      <div className="space-y-0.5 text-sm">
        <div className="flex flex-wrap justify-between items-center gap-2 py-2.5 border-b border-border/40">
          <span className="text-muted-foreground">Valor Inicial</span>
          <span className="font-medium num"><Currency value={summary.valorJaGuardado} /></span>
        </div>
        
        <div className="flex flex-wrap justify-between items-center gap-2 py-2.5 border-b border-border/40">
          <span className="text-muted-foreground">Aportes regulares</span>
          <span className="font-medium num">+<Currency value={totalAportesRegulares} /></span>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-2 py-2.5 border-b border-border/40">
          <span className="text-muted-foreground">Aportes extras</span>
          <span className="font-medium num">+<Currency value={totalExtras} /></span>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-2 py-2.5 border-b border-border/40">
          <span className="text-muted-foreground">Rendimento Acumulado</span>
          <span className="font-medium text-success bg-success/10 border border-success/20 px-2 py-0.5 rounded-md text-xs num">
            +<Currency value={rendimentoAcumuladoFinal} />
          </span>
        </div>

        {totalRetiradoFinal > 0 ? (
          <div className="flex flex-wrap justify-between items-center gap-2 py-2.5 border-b border-border/40">
            <span className="text-muted-foreground">Total Retirado</span>
            <span className="font-medium text-destructive bg-destructive/10 border border-destructive/20 px-2 py-0.5 rounded-md text-xs num">
              -<Currency value={totalRetiradoFinal} />
            </span>
          </div>
        ) : null}

        <div className="flex flex-wrap justify-between items-center gap-2 pt-3">
          <span className="text-muted-foreground font-medium">Total acumulado</span>
          <span className="text-lg md:text-xl font-display font-semibold text-primary num">
            <Currency value={totalAcumuladoFinal} />
          </span>
        </div>
      </div>
    </Card>
  );
}
