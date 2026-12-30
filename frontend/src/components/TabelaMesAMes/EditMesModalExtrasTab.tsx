"use client";

import { Pencil, Plus, RotateCcw, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { MoneyInput } from "@/components/MoneyInput";
import { brl } from "@/lib/finance";
import type { EditMesModalExtraItem } from "./EditMesModal";

export const ORIGENS_PREDEFINIDAS = [
  "13º Salário",
  "FGTS",
  "Bônus",
  "Hora Extra",
  "Férias",
  "Freelance",
  "Restituição IR",
  "PLR",
  "Venda de bem",
  "Herança",
  "Presente",
  "Outro...",
];

export const MOTIVOS_RETIRADA_PREDEFINIDOS = [
  "Emergência",
  "Reforma",
  "Outro Investimento",
  "Despesa Imprevista",
  "Outro...",
];

export interface EditMesModalExtrasTabProps {
  extrasDoMes: EditMesModalExtraItem[];
  pessoas: { id: string; nome: string; aporte_mensal?: number }[];
  editingExtraIndex: number | null;
  novoExtraTipo: "aporte" | "retirada";
  setNovoExtraTipo: (tipo: "aporte" | "retirada") => void;
  novoExtraPessoa: string;
  setNovoExtraPessoa: (pessoaId: string) => void;
  novoExtraOrigemMode: "predefined" | "custom";
  setNovoExtraOrigemMode: (mode: "predefined" | "custom") => void;
  novoExtraOrigemPredefined: string;
  setNovoExtraOrigemPredefined: (val: string) => void;
  novoExtraMotivoPredefined: string;
  setNovoExtraMotivoPredefined: (val: string) => void;
  novoExtraOrigemCustom: string;
  setNovoExtraOrigemCustom: (val: string) => void;
  novoExtraValor: number | "";
  setNovoExtraValor: (val: number | "") => void;
  novoExtraDia: number;
  setNovoExtraDia: (dia: number) => void;
  addingExtra: boolean;
  onStartEdit: (extra: EditMesModalExtraItem) => void;
  onCancelEdit: () => void;
  onSubmitExtra: () => void;
  onDeleteExtra: (index: number) => void;
  onRevertExtra?: (index: number) => void;
}

export function EditMesModalExtrasTab({
  extrasDoMes,
  pessoas,
  editingExtraIndex,
  novoExtraTipo,
  setNovoExtraTipo,
  novoExtraPessoa,
  setNovoExtraPessoa,
  novoExtraOrigemMode,
  setNovoExtraOrigemMode,
  novoExtraOrigemPredefined,
  setNovoExtraOrigemPredefined,
  novoExtraMotivoPredefined,
  setNovoExtraMotivoPredefined,
  novoExtraOrigemCustom,
  setNovoExtraOrigemCustom,
  novoExtraValor,
  setNovoExtraValor,
  novoExtraDia,
  setNovoExtraDia,
  addingExtra,
  onStartEdit,
  onCancelEdit,
  onSubmitExtra,
  onDeleteExtra,
  onRevertExtra,
}: EditMesModalExtrasTabProps) {
  return (
    <div className="space-y-4">
      {extrasDoMes.length > 0 && (
        <div className="space-y-2">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
            Movimentações do Mês ({extrasDoMes.length})
          </span>
          <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar pr-0.5">
            {extrasDoMes.map((extra) => {
              const isRetirada = String(extra.tipo || "").toLowerCase() === "retirada" || Number(extra.valor) < 0;
              const isRevertido = !!extra.revertido;
              return (
                <div
                  key={extra.index}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs transition-all ${
                    isRevertido
                      ? "opacity-50 bg-secondary/10 border-border/30 line-through"
                      : isRetirada
                        ? "border-destructive/30 bg-destructive/10"
                        : "border-success/30 bg-success/5"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isRetirada ? "bg-destructive/15 text-destructive" : "bg-success/15 text-success"
                      }`}
                    >
                      {isRetirada ? <TrendingDown className="h-4 w-4" /> : <TrendingUp className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-foreground truncate">
                          {extra.motivo || extra.origem}
                        </span>
                        {isRevertido && (
                          <span className="text-[10px] uppercase px-1.5 py-0.5 bg-warning/20 text-warning font-semibold rounded not-italic">
                            Revertido
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-muted-foreground block truncate mt-0.5">
                        {extra.pessoaNome || "Conjunto"}
                        {extra.data && ` • Dia ${extra.data.split("-")[2] || extra.data}`}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 not-italic border-t sm:border-t-0 pt-2 sm:pt-0 border-border/30">
                    <span className={`font-bold num text-sm ${isRetirada ? "text-destructive" : "text-success"}`}>
                      {isRetirada ? "-" : "+"}{brl(Math.abs(Number(extra.valor)))}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onStartEdit(extra)}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
                        title="Editar movimentação"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {onRevertExtra && (
                        <button
                          type="button"
                          onClick={() => onRevertExtra(extra.index)}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
                          title={isRevertido ? "Desfazer reversão" : "Reverter movimentação"}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteExtra(extra.index)}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                        title="Excluir"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="p-4 sm:p-5 rounded-2xl border border-border/70 bg-card space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {editingExtraIndex !== null ? (
              <>
                <Pencil className="w-4 h-4 text-accent" />
                <span className="text-xs sm:text-sm font-semibold text-foreground">Editar Movimentação</span>
              </>
            ) : (
              <span className="text-xs sm:text-sm font-semibold text-foreground">Nova Movimentação no Mês</span>
            )}
          </div>

          {editingExtraIndex !== null && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="text-xs text-muted-foreground hover:text-foreground underline decoration-dotted cursor-pointer"
            >
              Cancelar edição
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 p-1 bg-secondary/50 rounded-xl border border-border/50 gap-1">
          <button
            type="button"
            onClick={() => setNovoExtraTipo("aporte")}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              novoExtraTipo === "aporte"
                ? "bg-success text-success-foreground shadow-xs font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            <span>Aporte Extra</span>
          </button>
          <button
            type="button"
            onClick={() => setNovoExtraTipo("retirada")}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              novoExtraTipo === "retirada"
                ? "bg-destructive text-destructive-foreground shadow-xs font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5 shrink-0" />
            <span>Retirada</span>
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            {novoExtraTipo === "retirada" ? "Titular da retirada" : "Participante"}
          </label>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setNovoExtraPessoa("conjunto")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                novoExtraPessoa === "conjunto"
                  ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                  : "bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground border border-border/50"
              }`}
            >
              Conjunto
            </button>
            {pessoas.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setNovoExtraPessoa(p.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                  novoExtraPessoa === p.id
                    ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                    : "bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground border border-border/50"
                }`}
              >
                {p.nome.split(" ")[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            {novoExtraTipo === "retirada" ? "Motivo da Retirada" : "Origem do Aporte"}
          </label>
          {novoExtraOrigemMode === "predefined" ? (
            <select
              value={novoExtraTipo === "retirada" ? novoExtraMotivoPredefined : novoExtraOrigemPredefined}
              onChange={(e) => {
                if (e.target.value === "Outro...") {
                  setNovoExtraOrigemMode("custom");
                } else if (novoExtraTipo === "retirada") {
                  setNovoExtraMotivoPredefined(e.target.value);
                } else {
                  setNovoExtraOrigemPredefined(e.target.value);
                }
              }}
              className="w-full h-10 px-3 rounded-xl border border-border bg-background text-xs sm:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all cursor-pointer"
            >
              {(novoExtraTipo === "retirada" ? MOTIVOS_RETIRADA_PREDEFINIDOS : ORIGENS_PREDEFINIDAS).map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          ) : (
            <div className="flex gap-2">
              <input
                autoFocus
                type="text"
                value={novoExtraOrigemCustom}
                onChange={(e) => setNovoExtraOrigemCustom(e.target.value)}
                placeholder={novoExtraTipo === "retirada" ? "Motivo da retirada..." : "Origem do aporte..."}
                className="flex-1 h-10 px-3 rounded-xl border border-border bg-background text-xs sm:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              <button
                type="button"
                onClick={() => { setNovoExtraOrigemMode("predefined"); setNovoExtraOrigemCustom(""); }}
                className="h-10 px-3 text-xs border border-border rounded-xl bg-secondary text-muted-foreground hover:text-foreground shrink-0 cursor-pointer transition-colors"
                title="Voltar para opções pré-definidas"
              >
                ← Voltar
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Dia do Mês</label>
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 5, 20].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setNovoExtraDia(d)}
                  className={`h-10 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    novoExtraDia === d
                      ? "bg-accent text-accent-foreground shadow-2xs font-bold"
                      : "bg-secondary/40 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary/70"
                  }`}
                >
                  Dia {d}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={31}
                value={novoExtraDia}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  if (!isNaN(parsed)) {
                    setNovoExtraDia(Math.min(31, Math.max(1, parsed)));
                  }
                }}
                aria-label="Dia personalizado"
                title="Outro dia do mês (1 a 31)"
                className="h-10 w-full rounded-xl border border-border bg-background px-2 text-center text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Valor</label>
            <MoneyInput
              variant="money"
              min={0}
              value={novoExtraValor}
              onChange={(v) => setNovoExtraValor(v)}
              className="h-10 text-xs sm:text-sm bg-background border-border"
              placeholder="R$ 0,00"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={addingExtra || !novoExtraValor || Number(novoExtraValor) <= 0 || (novoExtraOrigemMode === "custom" && !novoExtraOrigemCustom.trim())}
          onClick={onSubmitExtra}
          className={`w-full h-11 rounded-xl font-semibold text-xs sm:text-sm disabled:opacity-50 transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer ${
            novoExtraTipo === "retirada"
              ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
              : "bg-success text-success-foreground hover:bg-success/90"
          }`}
        >
          {novoExtraTipo === "retirada" ? <TrendingDown className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>
            {addingExtra
              ? "Salvando..."
              : editingExtraIndex !== null
                ? novoExtraTipo === "retirada"
                  ? "Salvar Alterações da Retirada"
                  : "Salvar Alterações do Aporte"
                : novoExtraTipo === "retirada"
                  ? "Confirmar Retirada"
                  : "Adicionar Aporte Extra"}
          </span>
        </button>
      </div>
    </div>
  );
}
