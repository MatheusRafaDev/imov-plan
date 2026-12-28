"use client";

import { ParticipanteSummary } from "@/types/simulacao";
import { Card } from "@/components/ui/card";
import { Currency } from "@/components/ui/Currency";
import { Percentage } from "@/components/ui/Percentage";
import { ArrowDownRight, ArrowUpRight, CheckCircle2, CircleDollarSign, Target, Users } from "lucide-react";
import { getParticipantColor } from "@/utils/participantColors";

interface ParticipantsCardProps {
  participantes: ParticipanteSummary[];
  saldoAtual?: number;
  saldoPlanejado?: number;
  metasPorPessoa?: Record<string, number>;
  saldosAtuaisPorPessoa?: Record<string, number>;
  saldosPlanejadosPorPessoa?: Record<string, number>;
}

export function ParticipantsCard({
  participantes,
  saldoAtual,
  saldoPlanejado,
  metasPorPessoa = {},
  saldosAtuaisPorPessoa = {},
  saldosPlanejadosPorPessoa = {},
}: ParticipantsCardProps) {
  if (!participantes || participantes.length === 0) return null;

  const hasResumoHoje = saldoAtual !== undefined && saldoPlanejado !== undefined;
  const diferencaGeral = hasResumoHoje ? saldoAtual - saldoPlanejado : 0;
  const acima = diferencaGeral > 0.005;
  const abaixo = diferencaGeral < -0.005;

  return (
    <Card className="p-4 sm:p-5 border-border/50 rounded-xl flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-muted-foreground" />
          <div>
            <h3 className="font-display text-base font-medium leading-tight">Divisão por Participante</h3>
            {hasResumoHoje && (
              <p className="text-[11px] text-muted-foreground">Saldo atual x planejado até hoje e projeção final</p>
            )}
          </div>
        </div>
        {hasResumoHoje && (
          <span
            className={`inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              acima
                ? "bg-success/10 text-success"
                : abaixo
                  ? "bg-destructive/10 text-destructive"
                  : "bg-secondary text-muted-foreground"
            }`}
          >
            {acima ? (
              <ArrowUpRight className="h-3.5 w-3.5" />
            ) : abaixo ? (
              <ArrowDownRight className="h-3.5 w-3.5" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            {acima ? "Adiantado" : abaixo ? "Abaixo do plano" : "No plano"}
          </span>
        )}
      </div>

      {hasResumoHoje && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-accent/15 bg-accent/5 px-3 py-2.5">
            <div className="mb-0.5 flex items-center justify-between">
              <p className="text-[11px] font-medium text-muted-foreground">Saldo atual</p>
              <CircleDollarSign className="h-3.5 w-3.5 text-accent" />
            </div>
            <p className="font-display text-lg font-semibold tracking-tight num">
              <Currency value={saldoAtual} />
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-secondary/30 px-3 py-2.5">
            <div className="mb-0.5 flex items-center justify-between">
              <p className="text-[11px] font-medium text-muted-foreground">Saldo planejado</p>
              <Target className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2">
              <p className="font-display text-lg font-semibold tracking-tight num">
                <Currency value={saldoPlanejado} />
              </p>
              <span
                className={`text-[11px] font-semibold num ${
                  acima ? "text-success" : abaixo ? "text-destructive" : "text-muted-foreground"
                }`}
              >
                {acima ? (
                  <>+<Currency value={diferencaGeral} /></>
                ) : abaixo ? (
                  <>-<Currency value={Math.abs(diferencaGeral)} /></>
                ) : (
                  "No plano"
                )}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {participantes.map((p, idx) => {
          const pColor = getParticipantColor(idx);
          const metaIndividual = Number(metasPorPessoa[p.participanteId] || 0);
          const temMeta = metaIndividual > 0;
          const temSaldoHoje = p.participanteId in saldosAtuaisPorPessoa;
          const saldoHoje = Number(saldosAtuaisPorPessoa[p.participanteId] ?? 0);
          const temSaldoPlanejado = p.participanteId in saldosPlanejadosPorPessoa;
          const saldoPlanejadoPessoa = Number(saldosPlanejadosPorPessoa[p.participanteId] ?? 0);
          const diferencaPessoa = saldoHoje - saldoPlanejadoPessoa;

          const faltaHoje = temMeta ? Math.max(0, metaIndividual - saldoHoje) : 0;
          const excedenteHoje = temMeta ? Math.max(0, saldoHoje - metaIndividual) : 0;
          const percHoje = temMeta ? Math.min(100, Math.max(0, (saldoHoje / metaIndividual) * 100)) : 0;
          const diffMetaFinal = temMeta ? p.saldoFinal - metaIndividual : 0;

          const barraValor = temMeta && temSaldoHoje ? percHoje : p.percentualDoTotal;
          const barraCor = temMeta && temSaldoHoje && faltaHoje <= 0 ? "bg-success" : pColor.bar;

          return (
            <div
              key={p.participanteId}
              className="rounded-lg border border-border/50 bg-secondary/15 px-3 py-2.5 flex flex-col gap-2"
            >
              <div className="flex flex-wrap justify-between items-end gap-x-3 gap-y-1">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold min-w-0">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${pColor.dot}`} />
                    <span className="truncate">{p.nome}</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Projeção final: <span className="font-medium text-foreground num"><Currency value={p.saldoFinal} /></span> (<Percentage value={p.percentualDoTotal} />)
                  </p>
                </div>
                <div className="flex items-end gap-3 shrink-0">
                  <div className="text-right">
                    <p className="text-[10px] text-muted-foreground">Investido</p>
                    <p className="text-xs font-medium num">
                      <Currency value={p.aportadoTotal + p.valorInicial} />
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-muted-foreground">Rendimento</p>
                    <p className="text-xs font-medium text-success num">
                      +<Currency value={p.rendimentoTotal} />
                    </p>
                  </div>
                </div>
              </div>

              <div className="h-1.5 overflow-hidden rounded-full bg-border/70">
                <div
                  className={`h-full rounded-full transition-all ${barraCor}`}
                  style={{ width: `${Math.min(100, Math.max(0, barraValor))}%` }}
                />
              </div>

              {(temSaldoHoje || temSaldoPlanejado || temMeta) && (
                <div className="rounded-md bg-background/70 border border-border/40 px-2.5 py-1.5 space-y-1 text-xs">
                  {(temSaldoHoje || temSaldoPlanejado) && (
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                      <span className="text-muted-foreground">
                        {temSaldoHoje && (
                          <>
                            Hoje: <strong className="text-foreground num"><Currency value={saldoHoje} /></strong>
                          </>
                        )}
                        {temSaldoHoje && temSaldoPlanejado && " · "}
                        {temSaldoPlanejado && (
                          <>
                            Planejado: <span className="font-medium text-foreground num"><Currency value={saldoPlanejadoPessoa} /></span>
                          </>
                        )}
                      </span>
                      {temSaldoHoje && temSaldoPlanejado && (
                        <span
                          className={`font-medium num ${
                            diferencaPessoa > 0.005
                              ? "text-success"
                              : diferencaPessoa < -0.005
                                ? "text-destructive"
                                : "text-muted-foreground"
                          }`}
                        >
                          {diferencaPessoa > 0.005 ? (
                            <>+<Currency value={diferencaPessoa} /> vs plano</>
                          ) : diferencaPessoa < -0.005 ? (
                            <>-<Currency value={Math.abs(diferencaPessoa)} /> vs plano</>
                          ) : (
                            "No planejado"
                          )}
                        </span>
                      )}
                    </div>
                  )}

                  {temMeta && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 ${
                        temSaldoHoje || temSaldoPlanejado ? "pt-1 border-t border-border/40" : ""
                      }`}
                    >
                      <span className="text-muted-foreground">
                        Meta: <strong className="text-foreground num"><Currency value={metaIndividual} /></strong>
                        {temSaldoHoje && <span className="text-[11px]"> ({percHoje.toFixed(1)}%)</span>}
                      </span>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        {temSaldoHoje && (
                          <span className={faltaHoje <= 0 ? "text-success font-medium" : "text-accent font-medium"}>
                            {faltaHoje <= 0 ? (
                              <>Atingida (+<Currency value={excedenteHoje} />)</>
                            ) : (
                              <>Falta <Currency value={faltaHoje} /></>
                            )}
                          </span>
                        )}
                        <span className={diffMetaFinal >= 0 ? "text-success font-medium" : "text-destructive font-medium"}>
                          {diffMetaFinal >= 0 ? (
                            <>No prazo: +<Currency value={diffMetaFinal} /></>
                          ) : (
                            <>No prazo: -<Currency value={Math.abs(diffMetaFinal)} /></>
                          )}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
