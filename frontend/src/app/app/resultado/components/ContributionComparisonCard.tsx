"use client";

import { Card } from "@/components/ui/card";
import { Currency } from "@/components/ui/Currency";
import { ArrowDownRight, ArrowUpRight, CalendarX2, CheckCircle2, CircleDollarSign, Equal, Target, Users } from "lucide-react";

interface ContributionComparisonCardProps {
  saldoAtual: number;
  saldoPlanejado: number;
  participantes?: Array<{ id: string; nome: string; saldoAtual: number; saldoPlanejado: number }>;
  mesComMaiorFalha?: { mes: number; data: string; valor: number } | null;
}

export function ContributionComparisonCard({ saldoAtual, saldoPlanejado, participantes = [], mesComMaiorFalha = null }: ContributionComparisonCardProps) {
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
                const percentualPessoa = participante.saldoPlanejado > 0
                  ? Math.min(100, Math.max(0, (participante.saldoAtual / participante.saldoPlanejado) * 100))
                  : 100;
                return (
                  <div key={participante.id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{participante.nome}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">Planejado: {formatCurrency(participante.saldoPlanejado)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold tabular-nums">{formatCurrency(participante.saldoAtual)}</p>
                        <p className={`text-xs font-medium ${diferencaPessoa > 0.005 ? "text-success" : diferencaPessoa < -0.005 ? "text-destructive" : "text-muted-foreground"}`}>
                          {diferencaPessoa > 0.005 ? `+${formatCurrency(diferencaPessoa)}` : diferencaPessoa < -0.005 ? `-${formatCurrency(Math.abs(diferencaPessoa))}` : "No planejado"}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border/70">
                      <div className={`h-full rounded-full ${diferencaPessoa < -0.005 ? "bg-destructive" : diferencaPessoa > 0.005 ? "bg-success" : "bg-accent"}`} style={{ width: `${percentualPessoa}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {mesComMaiorFalha && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4">
            <CalendarX2 className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <div>
              <p className="text-sm font-semibold text-foreground">Mês com maior desvio de aporte</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                No Mês {mesComMaiorFalha.mes} ({formatMonth(mesComMaiorFalha.data)}), faltaram {formatCurrency(mesComMaiorFalha.valor)} em relação ao aporte planejado.
              </p>
            </div>
          </div>
        )}

        <div className="mt-5 rounded-xl bg-secondary/35 p-4">
          <div className="mb-2 flex items-center justify-between gap-3 text-xs"><span className="font-medium text-muted-foreground">Do planejado para hoje</span><span className="font-semibold text-foreground">{percentualExibido}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-border/70" role="progressbar" aria-label="Percentual do planejamento atingido" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentualExibido}>
            <div className={`h-full rounded-full transition-all ${acima ? "bg-success" : abaixo ? "bg-destructive" : "bg-accent"}`} style={{ width: `${percentualPlanejado}%` }} />
          </div>
          <div className={`mt-3 flex items-center gap-2 text-sm font-medium ${cor}`}>
            <Icon className="h-4 w-4 shrink-0" />
            <span>{acima ? `Você está ${formatCurrency(Math.abs(diferenca))} acima do planejamento.` : abaixo ? `Faltam ${formatCurrency(Math.abs(diferenca))} para alcançar o planejado hoje.` : "Você está exatamente no planejamento."}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

function formatMonth(data: string) {
  const match = String(data).match(/^(\d{4})-(\d{2})/);
  if (!match) return "mês não informado";
  return new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" })
    .format(new Date(`${match[1]}-${match[2]}-01T12:00:00Z`))
    .replace(".", "");
}
