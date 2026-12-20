"use client";

import { useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Info, Target, TrendingUp, X } from "lucide-react";
import { brl, calcularEvolucaoDiariaDoMes } from "@/lib/finance";
import { Button } from "@/components/ui/button";
import { useModalAccessibility } from "@/hooks/useModalAccessibility";
import { getBrasiliaToday } from "@/utils/dates";

export interface DetalheMesDiarioModalProps {
  isOpen: boolean;
  onClose: () => void;
  mes: number;
  dataReferencia: string;
  saldoInicialMes: number;
  saldosIniciaisPorPessoa?: Record<string, number>;
  aporteRegular: number;
  aportesExtras?: Array<{ data?: string; valor: number; origem?: string; motivo?: string; tipo?: "aporte" | "retirada"; revertido?: boolean; pessoaId?: string; pessoaNome?: string }>;
  taxaCdiAnual?: number;
  percentualCdi?: number;
  tipoInvestimento?: string;
  diaAporteInicial?: number;
  pessoas?: Array<{ id: string; nome: string; aporte_mensal: number; diaAporte?: number }>;
  onSalvarDiaAporte?: (novoDia: number, aplicarParaTodos: boolean) => void;
  onSalvarDiaAportePessoa?: (pessoaId: string, novoDia: number) => void;
}

export function DetalheMesDiarioModal({
  isOpen,
  onClose,
  mes,
  dataReferencia,
  saldoInicialMes,
  saldosIniciaisPorPessoa,
  aporteRegular,
  aportesExtras = [],
  taxaCdiAnual = 10.5,
  percentualCdi,
  tipoInvestimento = "cdb_100",
  diaAporteInicial = 5,
  pessoas = [],
}: DetalheMesDiarioModalProps) {
  const [mostrarTodos, setMostrarTodos] = useState(false);
  useModalAccessibility(onClose, !isOpen);

  const hoje = getBrasiliaToday();
  const isMesAtual = useMemo(() => {
    const match = String(dataReferencia).match(/^(\d{4})-(\d{2})/);
    return !!match && Number(match[1]) === hoje.ano && Number(match[2]) === hoje.mes;
  }, [dataReferencia, hoje.ano, hoje.mes]);

  const resultado = useMemo(() => calcularEvolucaoDiariaDoMes({
    dataReferencia,
    mesSimulacao: mes,
    saldoInicialMes,
    saldosIniciaisPorPessoa,
    aporteRegular,
    diaAporteRegular: diaAporteInicial,
    aportesParticipantes: pessoas.map((p) => ({
      pessoaId: p.id,
      pessoaNome: p.nome,
      valor: Number(p.aporte_mensal || 0),
      diaAporte: p.diaAporte ?? diaAporteInicial,
    })),
    aportesExtras,
    taxaCdiAnual,
    percentualCdi,
    tipoInvestimento,
  }), [dataReferencia, mes, saldoInicialMes, saldosIniciaisPorPessoa, aporteRegular, diaAporteInicial, pessoas, aportesExtras, taxaCdiAnual, percentualCdi, tipoInvestimento]);

  const itemHoje = isMesAtual ? resultado.dias.find((dia) => dia.dia === hoje.dia) : undefined;
  const saldoPrincipal = itemHoje?.saldoFinal ?? resultado.saldoFinalMes;
  const diasVisiveis = mostrarTodos
    ? resultado.dias
    : resultado.dias.filter((dia) => dia.isDiaUtil || dia.totalAportesDoDia !== 0 || dia.detalhesExtras.length > 0 || (isMesAtual && dia.dia === hoje.dia));

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section role="dialog" aria-modal="true" aria-labelledby="titulo-evolucao-diaria" className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border/70 bg-card text-card-foreground shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-border/50 px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent"><CalendarDays className="h-4 w-4" /></div>
            <div>
              <h3 id="titulo-evolucao-diaria" className="font-display text-lg font-semibold">Evolução diária</h3>
              <p className="text-xs text-muted-foreground">Mês {mes} · {resultado.nomeMes}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"><X className="h-5 w-5" /></button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Resumo label="Saldo no início" valor={brl(resultado.saldoInicialMes)} icone={<Target className="h-4 w-4" />} />
            <Resumo label="Aportes no mês" valor={formatarComSinal(resultado.totalAportesMes)} destaque={resultado.totalAportesMes < 0 ? "text-destructive" : "text-accent"} />
            <Resumo label={itemHoje ? "Saldo hoje" : "Saldo no fim do mês"} valor={brl(saldoPrincipal)} destaque="text-foreground" icone={<TrendingUp className="h-4 w-4" />} />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold">Movimentações do mês</h4>
              <p className="text-xs text-muted-foreground">Rendimento líquido já considera os dias úteis.</p>
            </div>
            <button type="button" onClick={() => setMostrarTodos((atual) => !atual)} className="shrink-0 text-xs font-semibold text-accent hover:underline">
              {mostrarTodos ? "Ver dias relevantes" : "Ver todos os dias"}
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-border/60">
            <div className="max-h-[42vh] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-secondary/80 text-xs text-muted-foreground backdrop-blur">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium">Dia</th>
                    <th className="px-4 py-3 text-right font-medium">Aportes</th>
                    <th className="px-4 py-3 text-right font-medium">Extras</th>
                    <th className="px-4 py-3 text-right font-medium">Rendimento</th>
                    <th className="px-4 py-3 text-right font-medium">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {diasVisiveis.map((dia) => {
                    const isHoje = isMesAtual && dia.dia === hoje.dia;
                    const totalExtrasDia = dia.detalhesExtras.reduce((acc, e) => acc + (e.tipo === "retirada" ? -e.valor : e.valor), 0);
                    const totalAporteRegularDia = dia.totalAportesDoDia - totalExtrasDia;
                    const temMovimento = totalAporteRegularDia !== 0 || totalExtrasDia !== 0;
                    return <tr key={dia.dia} className={isHoje ? "bg-accent/10" : temMovimento ? "bg-secondary/20" : ""}>
                      <td className="px-4 py-3"><span className="font-semibold">{String(dia.dia).padStart(2, "0")}</span><span className="ml-2 text-xs text-muted-foreground">{dia.diaSemana}</span>{isHoje && <span className="ml-2 rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-foreground">HOJE</span>}</td>
                      <td className={`px-4 py-3 text-right font-medium ${totalAporteRegularDia < 0 ? "text-destructive" : "text-accent"}`}>{totalAporteRegularDia !== 0 ? formatarComSinal(totalAporteRegularDia) : "—"}</td>
                      <td className={`px-4 py-3 text-right font-medium ${totalExtrasDia < 0 ? "text-destructive" : "text-accent"}`}>{totalExtrasDia !== 0 ? formatarComSinal(totalExtrasDia) : "—"}</td>
                      <td className="px-4 py-3 text-right text-success">{dia.rendimentoDoDia > 0 ? `+${brl(dia.rendimentoDoDia)}` : "—"}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{brl(dia.saldoFinal)}</td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <footer className="flex items-center justify-between gap-4 border-t border-border/50 bg-secondary/10 px-5 py-3 sm:px-6">
          <p className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex"><Info className="h-3.5 w-3.5" /> CDI de {taxaCdiAnual}% ao ano</p>
          <Button type="button" onClick={onClose} className="ml-auto h-9 px-5">Fechar</Button>
        </footer>
      </section>
    </div>,
    document.body
  );
}

function Resumo({ label, valor, destaque = "text-foreground", icone }: { label: string; valor: string; destaque?: string; icone?: ReactNode }) {
  return <div className="rounded-xl bg-secondary/35 p-4"><div className="mb-2 flex items-center justify-between text-xs text-muted-foreground"><span>{label}</span>{icone}</div><p className={`font-display text-lg font-semibold tabular-nums ${destaque}`}>{valor}</p></div>;
}

function formatarComSinal(valor: number) {
  if (valor === 0) return "—";
  return `${valor > 0 ? "+" : "-"}${brl(Math.abs(valor))}`;
}
