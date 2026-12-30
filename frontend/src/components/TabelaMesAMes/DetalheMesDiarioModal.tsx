"use client";

import { useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Filter, Info, Target, TrendingUp, Users, X } from "lucide-react";
import { brl, calcularEvolucaoDiariaDoMes } from "@/lib/finance";
import { Button } from "@/components/ui/button";
import { useModalAccessibility } from "@/hooks/useModalAccessibility";
import { getBrasiliaToday } from "@/utils/dates";
import { getParticipantColor } from "@/utils/participantColors";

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

function primeiroNome(nome?: string): string {
  const trimmed = (nome || "").trim();
  if (!trimmed) return "Participante";
  return trimmed.split(/\s+/)[0];
}

function labelTipoInvestimento(tipo?: string, taxaCdiAnual = 10.5, percentualCdi?: number): string {
  switch ((tipo || "").toLowerCase()) {
    case "poupanca":
      return "Poupança";
    case "lci_lca":
      return "LCI / LCA (isento de IR)";
    case "cdb_100":
      return `CDB 100% do CDI (${taxaCdiAnual}% a.a.)`;
    case "cdb_120":
      return `CDB 120% do CDI (${taxaCdiAnual}% a.a.)`;
    case "tesouro_selic":
      return `Tesouro Selic (${taxaCdiAnual}% a.a.)`;
    case "fundo_di":
      return `Fundo DI (${taxaCdiAnual}% a.a.)`;
    case "conta_corrente":
      return "Conta corrente remunerada";
    default:
      return percentualCdi ? `${percentualCdi}% do CDI (${taxaCdiAnual}% a.a.)` : `CDI de ${taxaCdiAnual}% ao ano`;
  }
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
  useModalAccessibility(onClose, !isOpen);
  const [pessoaSelecionada, setPessoaSelecionada] = useState<string>("todos");
  const [somenteMovimento, setSomenteMovimento] = useState(false);

  const multiPessoas = pessoas.length > 1;
  const pessoaAtiva =
    pessoaSelecionada !== "todos"
      ? pessoas.find((p) => p.id === pessoaSelecionada) ?? null
      : null;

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
  const diaReferenciaSaldo = itemHoje ?? resultado.dias[resultado.dias.length - 1];
  const diasAteReferencia = useMemo(() => {
    if (!diaReferenciaSaldo) return resultado.dias;
    return resultado.dias.filter((dia) => dia.dia <= diaReferenciaSaldo.dia);
  }, [resultado.dias, diaReferenciaSaldo]);
  const diasVisiveis = useMemo(() => {
    if (!somenteMovimento) return resultado.dias;
    const activeKey = pessoaAtiva?.id;
    const filtrados = resultado.dias.filter((dia) => {
      if (isMesAtual && dia.dia === hoje.dia) return true;
      const totalExtrasDia = activeKey
        ? Number(dia.extrasPorPessoa?.[activeKey] ?? 0)
        : dia.detalhesExtras.reduce((acc, e) => acc + (e.tipo === "retirada" ? -e.valor : e.valor), 0);
      const totalAporteRegularDia = activeKey
        ? Number(dia.aporteRegularPorPessoa?.[activeKey] ?? 0)
        : dia.aporteRegular;
      return Math.abs(totalAporteRegularDia) > 0.004 || Math.abs(totalExtrasDia) > 0.004;
    });
    return filtrados.length > 0 ? filtrados : resultado.dias;
  }, [somenteMovimento, resultado.dias, pessoaAtiva?.id, isMesAtual, hoje.dia]);

  const resumosPorPessoa = useMemo(() => {
    return pessoas.map((p, idx) => {
      const key = p.id || `p-${idx}`;
      const saldoInicialPessoa =
        saldosIniciaisPorPessoa && saldosIniciaisPorPessoa[key] !== undefined
          ? Number(saldosIniciaisPorPessoa[key]) || 0
          : pessoas.length > 0
            ? resultado.saldoInicialMes / pessoas.length
            : 0;
      const totalAportesPessoa = diasAteReferencia.reduce(
        (acc, d) => acc + Number(d.aportePorPessoa?.[key] ?? 0),
        0
      );
      const totalRendimentoPessoa = diasAteReferencia.reduce(
        (acc, d) => acc + Number(d.rendimentoPorPessoa?.[key] ?? 0),
        0
      );
      const saldoFinalPessoa = Number(
        diaReferenciaSaldo?.saldoPorPessoa?.[key] ?? saldoInicialPessoa
      );
      return {
        id: key,
        nome: p.nome || "Participante",
        nomeCurto: primeiroNome(p.nome),
        saldoInicial: saldoInicialPessoa,
        totalAportes: totalAportesPessoa,
        totalRendimento: totalRendimentoPessoa,
        saldoFinal: saldoFinalPessoa,
      };
    });
  }, [pessoas, saldosIniciaisPorPessoa, resultado, diasAteReferencia, diaReferenciaSaldo]);

  const resumoPessoaAtiva = pessoaAtiva
    ? resumosPorPessoa.find((r) => r.id === pessoaAtiva.id) ?? null
    : null;

  const totalAportesGeralAteReferencia = useMemo(
    () => diasAteReferencia.reduce((acc, d) => acc + Number(d.totalAportesDoDia || 0), 0),
    [diasAteReferencia]
  );
  const totalRendimentoGeralAteReferencia = useMemo(
    () => diasAteReferencia.reduce((acc, d) => acc + Number(d.rendimentoDoDia || 0), 0),
    [diasAteReferencia]
  );

  const totalRendimentoVisivel = resumoPessoaAtiva
    ? resumoPessoaAtiva.totalRendimento
    : totalRendimentoGeralAteReferencia;
  const saldoInicialVisivel = resumoPessoaAtiva
    ? resumoPessoaAtiva.saldoInicial
    : resultado.saldoInicialMes;
  const totalAportesVisivel = resumoPessoaAtiva
    ? resumoPessoaAtiva.totalAportes
    : totalAportesGeralAteReferencia;
  const saldoPrincipal = resumoPessoaAtiva
    ? resumoPessoaAtiva.saldoFinal
    : (itemHoje?.saldoFinal ?? resultado.saldoFinalMes);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-evolucao-diaria"
        className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card text-card-foreground shadow-2xl ${multiPessoas ? "max-w-5xl" : "max-w-3xl"}`}
      >
        <header className="flex items-center justify-between gap-3 border-b border-border/50 px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent"><CalendarDays className="h-4 w-4" /></div>
            <div>
              <h3 id="titulo-evolucao-diaria" className="font-display text-lg font-semibold">Evolução diária</h3>
              <p className="text-xs text-muted-foreground">
                Mês {mes} · {resultado.nomeMes}
                {resumoPessoaAtiva ? ` · ${resumoPessoaAtiva.nome}` : ""}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"><X className="h-5 w-5" /></button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          {multiPessoas && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-secondary/40 p-1.5 border border-border/50 w-fit">
              <button
                type="button"
                onClick={() => setPessoaSelecionada("todos")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  !pessoaAtiva
                    ? "bg-card text-foreground shadow-xs ring-1 ring-border/70"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Todos
              </button>
              {pessoas.map((p) => {
                const active = pessoaAtiva?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPessoaSelecionada(p.id)}
                    title={p.nome}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-card text-foreground shadow-xs ring-1 ring-border/70"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {primeiroNome(p.nome)}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Resumo label="Saldo no início" valor={brl(saldoInicialVisivel)} icone={<Target className="h-3.5 w-3.5" />} />
            <Resumo label={itemHoje ? "Aportes até hoje" : "Aportes no mês"} valor={formatarComSinal(totalAportesVisivel)} destaque={totalAportesVisivel < 0 ? "text-destructive" : "text-accent"} />
            <Resumo label={itemHoje ? "Rendimento até hoje" : "Rendimento"} valor={totalRendimentoVisivel > 0 ? `+${brl(totalRendimentoVisivel)}` : brl(0)} destaque="text-success" />
            <Resumo label={itemHoje ? "Saldo hoje" : "Saldo no fim"} valor={brl(saldoPrincipal)} destaque="text-foreground" icone={<TrendingUp className="h-3.5 w-3.5" />} />
          </div>

          {multiPessoas && !pessoaAtiva && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {resumosPorPessoa.map((r, idx) => (
                <div key={r.id} className="rounded-xl border border-border/50 bg-secondary/20 px-3.5 py-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0 text-sm font-semibold">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${getParticipantColor(idx).dot}`} />
                      <span className="truncate">{r.nome}</span>
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-foreground">
                      {brl(r.saldoFinal)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                    <span>Início: <strong className="text-foreground tabular-nums">{brl(r.saldoInicial)}</strong></span>
                    <span className={r.totalAportes < 0 ? "text-destructive font-medium tabular-nums" : "text-accent font-medium tabular-nums"}>
                      Aportes: {r.totalAportes === 0 ? brl(0) : formatarComSinal(r.totalAportes)}
                    </span>
                    <span className="text-success font-medium tabular-nums">
                      Rend.: {r.totalRendimento > 0 ? `+${brl(r.totalRendimento)}` : brl(0)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold">Movimentações do mês</h4>
              <p className="text-xs text-muted-foreground">Rendimento líquido já considera os dias úteis.</p>
            </div>
            <button
              type="button"
              onClick={() => setSomenteMovimento((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                somenteMovimento
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-border/60 bg-background text-muted-foreground hover:text-foreground hover:bg-secondary/50"
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              {somenteMovimento ? "Mostrando só movimentos" : "Só com movimento"}
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-border/60">
            <div className="max-h-[42vh] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-secondary/90 text-xs text-muted-foreground backdrop-blur">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-medium whitespace-nowrap">Dia</th>
                    <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">Aportes</th>
                    <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">Extras</th>
                    <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">Rendimento</th>
                    {!pessoaAtiva && multiPessoas ? (
                      <>
                        {resumosPorPessoa.map((r) => (
                          <th key={r.id} className="px-3 py-2.5 text-right font-medium whitespace-nowrap" title={r.nome}>
                            Saldo {r.nomeCurto}
                          </th>
                        ))}
                        <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">Total</th>
                      </>
                    ) : (
                      <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                        {pessoaAtiva ? `Saldo ${primeiroNome(pessoaAtiva.nome)}` : "Saldo"}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {diasVisiveis.map((dia) => {
                    const isHoje = isMesAtual && dia.dia === hoje.dia;
                    const activeKey = pessoaAtiva?.id;

                    const totalExtrasDia = activeKey
                      ? Number(dia.extrasPorPessoa?.[activeKey] ?? 0)
                      : dia.detalhesExtras.reduce((acc, e) => acc + (e.tipo === "retirada" ? -e.valor : e.valor), 0);
                    const totalAporteRegularDia = activeKey
                      ? Number(dia.aporteRegularPorPessoa?.[activeKey] ?? 0)
                      : dia.aporteRegular;
                    const rendimentoDia = activeKey
                      ? Number(dia.rendimentoPorPessoa?.[activeKey] ?? 0)
                      : dia.rendimentoDoDia;
                    const temMovimento = Math.abs(totalAporteRegularDia) > 0.004 || Math.abs(totalExtrasDia) > 0.004;

                    return (
                      <tr
                        key={dia.dia}
                        className={
                          isHoje
                            ? "bg-accent/10"
                            : temMovimento
                              ? "bg-secondary/25"
                              : !dia.isDiaUtil
                                ? "bg-secondary/10 text-muted-foreground/80"
                                : ""
                        }
                      >
                        <td className="px-3 py-2.5 whitespace-nowrap align-top">
                          <span className="font-semibold">{String(dia.dia).padStart(2, "0")}</span>
                          <span className="ml-1.5 text-xs text-muted-foreground">{dia.diaSemana}</span>
                          {isHoje && <span className="ml-1.5 rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-foreground">HOJE</span>}
                        </td>
                        <td className={`px-3 py-2.5 text-right align-top whitespace-nowrap ${totalAporteRegularDia < 0 ? "text-destructive" : "text-accent"}`}>
                          <div className="font-medium tabular-nums">
                            {Math.abs(totalAporteRegularDia) > 0.004 ? formatarComSinal(totalAporteRegularDia) : "—"}
                          </div>
                          {!pessoaAtiva && multiPessoas && Math.abs(totalAporteRegularDia) > 0.004 && (
                            <div className="mt-0.5 space-y-0.5 text-[10px] text-muted-foreground tabular-nums">
                              {resumosPorPessoa.map((r) => {
                                const val = Number(dia.aporteRegularPorPessoa?.[r.id] ?? 0);
                                if (Math.abs(val) <= 0.004) return null;
                                return <div key={r.id}>{r.nomeCurto}: {formatarComSinal(val)}</div>;
                              })}
                            </div>
                          )}
                        </td>
                        <td className={`px-3 py-2.5 text-right align-top whitespace-nowrap ${totalExtrasDia < 0 ? "text-destructive" : "text-accent"}`}>
                          <div className="font-medium tabular-nums">
                            {Math.abs(totalExtrasDia) > 0.004 ? formatarComSinal(totalExtrasDia) : "—"}
                          </div>
                          {!pessoaAtiva && multiPessoas && Math.abs(totalExtrasDia) > 0.004 && (
                            <div className="mt-0.5 space-y-0.5 text-[10px] text-muted-foreground tabular-nums">
                              {resumosPorPessoa.map((r) => {
                                const val = Number(dia.extrasPorPessoa?.[r.id] ?? 0);
                                if (Math.abs(val) <= 0.004) return null;
                                return <div key={r.id} className={val < 0 ? "text-destructive/80" : ""}>{r.nomeCurto}: {formatarComSinal(val)}</div>;
                              })}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right align-top whitespace-nowrap text-success">
                          <div className="tabular-nums">
                            {rendimentoDia > 0.004 ? `+${brl(rendimentoDia)}` : "—"}
                          </div>
                          {!pessoaAtiva && multiPessoas && rendimentoDia > 0.004 && (
                            <div className="mt-0.5 space-y-0.5 text-[10px] text-muted-foreground tabular-nums">
                              {resumosPorPessoa.map((r) => {
                                const val = Number(dia.rendimentoPorPessoa?.[r.id] ?? 0);
                                if (val <= 0.004) return null;
                                return <div key={r.id}>{r.nomeCurto}: +{brl(val)}</div>;
                              })}
                            </div>
                          )}
                        </td>
                        {!pessoaAtiva && multiPessoas ? (
                          <>
                            {resumosPorPessoa.map((r) => (
                              <td key={r.id} className="px-3 py-2.5 text-right align-top whitespace-nowrap tabular-nums text-foreground/90">
                                {brl(Number(dia.saldoPorPessoa?.[r.id] ?? 0))}
                              </td>
                            ))}
                            <td className="px-3 py-2.5 text-right align-top whitespace-nowrap font-semibold tabular-nums">
                              {brl(dia.saldoFinal)}
                            </td>
                          </>
                        ) : (
                          <td className="px-3 py-2.5 text-right align-top whitespace-nowrap font-semibold tabular-nums">
                            {brl(activeKey ? Number(dia.saldoPorPessoa?.[activeKey] ?? 0) : dia.saldoFinal)}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <footer className="flex items-center justify-between gap-4 border-t border-border/50 bg-secondary/10 px-5 py-3 sm:px-6">
          <p className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
            <Info className="h-3.5 w-3.5" /> {labelTipoInvestimento(tipoInvestimento, taxaCdiAnual, percentualCdi)}
          </p>
          <Button type="button" onClick={onClose} className="ml-auto h-9 px-5">Fechar</Button>
        </footer>
      </section>
    </div>,
    document.body
  );
}

function Resumo({ label, valor, destaque = "text-foreground", icone }: { label: string; valor: string; destaque?: string; icone?: ReactNode }) {
  return (
    <div className="rounded-xl bg-secondary/35 p-3">
      <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{label}</span>
        {icone}
      </div>
      <p className={`font-display text-base sm:text-lg font-semibold tabular-nums ${destaque}`}>{valor}</p>
    </div>
  );
}

function formatarComSinal(valor: number) {
  if (Math.abs(valor) <= 0.004) return "—";
  return `${valor > 0 ? "+" : "-"}${brl(Math.abs(valor))}`;
}
