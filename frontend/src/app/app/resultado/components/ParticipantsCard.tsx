"use client";

import { ParticipanteSummary } from "@/types/simulacao";
import { Card } from "@/components/ui/card";
import { Currency } from "@/components/ui/Currency";
import { Percentage } from "@/components/ui/Percentage";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { User } from "lucide-react";

interface ParticipantsCardProps {
  participantes: ParticipanteSummary[];
  metasPorPessoa?: Record<string, number>;
  saldosAtuaisPorPessoa?: Record<string, number>;
}

export function ParticipantsCard({
  participantes,
  metasPorPessoa = {},
  saldosAtuaisPorPessoa = {},
}: ParticipantsCardProps) {
  if (!participantes || participantes.length === 0) return null;

  return (
    <Card className="p-6 border-border/50 rounded-xl">
      <div className="flex items-center gap-2 mb-6">
        <User className="w-5 h-5 text-muted-foreground" />
        <h3 className="font-display text-lg font-medium">Divisão por Participante</h3>
      </div>

      <div className="space-y-6">
        {participantes.map((p) => {
          const metaIndividual = Number(metasPorPessoa[p.participanteId] || 0);
          const saldoHoje = Number(saldosAtuaisPorPessoa[p.participanteId] ?? 0);
          const temSaldoHoje = p.participanteId in saldosAtuaisPorPessoa;
          const faltaHoje = metaIndividual > 0 ? Math.max(0, metaIndividual - saldoHoje) : 0;
          const percHoje = metaIndividual > 0 ? Math.min(100, Math.max(0, (saldoHoje / metaIndividual) * 100)) : 0;
          const diffMetaFinal = metaIndividual > 0 ? p.saldoFinal - metaIndividual : 0;
          return (
          <div key={p.participanteId} className="flex flex-col gap-2">
            <div className="flex flex-wrap justify-between items-end gap-2">
              <div>
                <p className="font-medium">{p.nome}</p>
                <p className="text-xs text-muted-foreground">
                  Projeção final: <Currency value={p.saldoFinal} /> (<Percentage value={p.percentualDoTotal} />)
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Investido</p>
                <p className="text-sm font-medium">
                  <Currency value={p.aportadoTotal + p.valorInicial} />
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Rendimento</p>
                <p className="text-sm font-medium text-success">
                  +<Currency value={p.rendimentoTotal} />
                </p>
              </div>
            </div>
            <ProgressBar value={p.percentualDoTotal} showValue={false} height="h-1.5" />
            {metaIndividual > 0 && (
              <div className="rounded-lg bg-secondary/35 border border-border/40 px-3 py-2 space-y-1 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-muted-foreground">
                    Meta individual: <strong className="text-foreground"><Currency value={metaIndividual} /></strong>
                  </span>
                  <span className={diffMetaFinal >= 0 ? "text-success font-medium" : "text-destructive font-medium"}>
                    {diffMetaFinal >= 0
                      ? <>No prazo: atinge (+<Currency value={diffMetaFinal} />)</>
                      : <>No prazo: faltará <Currency value={Math.abs(diffMetaFinal)} /></>}
                  </span>
                </div>
                {temSaldoHoje && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                    <span>
                      Hoje: <strong className="text-foreground"><Currency value={saldoHoje} /></strong> ({percHoje.toFixed(1)}%)
                    </span>
                    <span className={faltaHoje <= 0 ? "text-success font-medium" : "text-accent font-medium"}>
                      {faltaHoje <= 0 ? "Meta já alcançada!" : <>Falta hoje: <Currency value={faltaHoje} /></>}
                    </span>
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
