"use client";

import { Card } from "@/components/ui/card";
import { Currency } from "@/components/ui/Currency";
import { ArrowDownRight, ArrowUpRight, CheckCircle2, CircleDollarSign, Equal, Target, Users } from "lucide-react";

interface ContributionComparisonCardProps {
  saldoAtual: number;
  saldoPlanejado: number;
  participantes?: Array<{
    id: string;
    nome: string;
    saldoAtual: number;
    saldoPlanejado: number;
    metaIndividual?: number;
  }>;
}

export function ContributionComparisonCard({ saldoAtual, saldoPlanejado, participantes = [] }: ContributionComparisonCardProps) {
  const diferenca = saldoAtual - saldoPlanejado;
  const acima = diferenca > 0.005;
  const abaixo = diferenca < -0.005;
  const Icon = acima ? ArrowUpRight : abaixo ? ArrowDownRight : Equal;
  const cor = acima ? "text-success" : abaixo ? "text-destructive" : "text-muted-foreground";
  const percentualPlanejado = saldoPlanejado > 0 ? Math.max(0, Math.min(100, (saldoAtual / saldoPlanejado) * 100)) : 100;
  const percentualExibido = Math.round(percentualPlanejado);

  return (
    <Card className="overflow-hidden rounded-2xl border-border/60 shadow-soft">
      <div className="p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent"><Target className="h-5 w-5" /></div>
            <div>
              <h3 className="font-display text-lg font-semibold">Seu saldo x planejamento</h3>
              <p className="text-xs text-muted-foreground">Acompanhe sua evolução até hoje</p>
            </div>
          </div>
          <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${acima ? "bg-success/10 text-success" : abaixo ? "bg-destructive/10 text-destructive" : "bg-secondary text-muted-foreground"}`}>
            {acima ? <ArrowUpRight className="h-3.5 w-3.5" /> : abaixo ? <ArrowDownRight className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
            {acima ? "Adiantado" : abaixo ? "Abaixo do plano" : "No plano"}
          </span>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-muted-foreground">Compare o saldo atual com o que você teria hoje se tivesse seguido exatamente os aportes mensais planejados.</p>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-accent/15 bg-accent/5 p-4">
            <div className="mb-3 flex items-center justify-between"><p className="text-xs font-medium text-muted-foreground">Saldo atual</p><CircleDollarSign className="h-4 w-4 text-accent" /></div>
            <p className="font-display text-2xl font-semibold tracking-tight"><Currency value={saldoAtual} /></p>
          </div>
          <div className="rounded-xl border border-border/60 bg-secondary/30 p-4">
            <div className="mb-3 flex items-center justify-between"><p className="text-xs font-medium text-muted-foreground">Saldo planejado</p><Target className="h-4 w-4 text-muted-foreground" /></div>
            <p className="font-display text-2xl font-semibold tracking-tight"><Currency value={saldoPlanejado} /></p>
          </div>
        </div>

        {participantes.length > 0 && (
          <div className="mt-5 rounded-xl border border-border/60">
            <div className="flex items-center gap-2 border-b border-border/50 px-4 py-3">
              <Users className="h-4 w-4 text-accent" />
              <div>
                <h4 className="text-sm font-semibold">Detalhamento por pessoa</h4>
                <p className="text-xs text-muted-foreground">Saldo atual comparado ao planejado até hoje.</p>
              </div>
            </div>
            <div className="divide-y divide-border/40">
              {participantes.map((participante) => {
                const diferencaPessoa = participante.saldoAtual - participante.saldoPlanejado;
                const metaIndividual = Number(participante.metaIndividual || 0);
                const temMeta = metaIndividual > 0;
                const faltaMeta = temMeta ? Math.max(0, metaIndividual - participante.saldoAtual) : 0;
                const excedenteMeta = temMeta ? Math.max(0, participante.saldoAtual - metaIndividual) : 0;
                const percentualPessoa = temMeta
                  ? Math.min(100, Math.max(0, (participante.saldoAtual / metaIndividual) * 100))
                  : participante.saldoPlanejado > 0
                    ? Math.min(100, Math.max(0, (participante.saldoAtual / participante.saldoPlanejado) * 100))
                    : 100;
                return (
                  <div key={participante.id} className="px-4 py-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{participante.nome}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Planejado até hoje: <span className="font-medium text-foreground">{formatCurrency(participante.saldoPlanejado)}</span>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold tabular-nums">{formatCurrency(participante.saldoAtual)}</p>
                        <p className={`text-xs font-medium ${diferencaPessoa > 0.005 ? "text-success" : diferencaPessoa < -0.005 ? "text-destructive" : "text-muted-foreground"}`}>
                          {diferencaPessoa > 0.005 ? `+${formatCurrency(diferencaPessoa)} vs plano` : diferencaPessoa < -0.005 ? `-${formatCurrency(Math.abs(diferencaPessoa))} vs plano` : "No planejado"}
                        </p>
                      </div>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-border/70">
                      <div
                        className={`h-full rounded-full transition-all ${
                          temMeta
                            ? (faltaMeta <= 0 ? "bg-success" : "bg-accent")
                            : (diferencaPessoa < -0.005 ? "bg-destructive" : diferencaPessoa > 0.005 ? "bg-success" : "bg-accent")
                        }`}
                        style={{ width: `${percentualPessoa}%` }}
                      />
                    </div>
                    {temMeta && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">
                          Meta: <strong className="text-foreground">{formatCurrency(metaIndividual)}</strong>{" "}
                          <span className="text-[11px]">({percentualPessoa.toFixed(1)}%)</span>
                        </span>
                        <span className={faltaMeta <= 0 ? "text-success font-medium" : "text-accent font-medium"}>
                          {faltaMeta <= 0
                            ? `Meta atingida (+${formatCurrency(excedenteMeta)})`
                            : `Falta ${formatCurrency(faltaMeta)}`}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

      </div>
    </Card>
  );
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}
