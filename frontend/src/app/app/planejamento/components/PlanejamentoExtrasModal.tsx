"use client";

import type { Dispatch, SetStateAction } from "react";
import { createPortal } from "react-dom";
import { Loader2, Plus, TrendingDown, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/MoneyInput";
import { brl } from "@/lib/finance";

export const ORIGENS = [
  "FGTS",
  "13º Salário",
  "Bônus",
  "Hora Extra",
  "Férias",
  "Freelance",
  "Restituição IR",
  "PLR",
  "Venda de bem",
  "Herança",
  "Presente",
  "Outro",
];

export const MOTIVOS_RETIRADA = [
  "Emergência",
  "Reforma",
  "Outro Investimento",
  "Despesa Imprevista",
  "Outro",
];

export type NovoAporteFormState = {
  tipo: "aporte" | "retirada";
  data: string;
  valor: number | "";
  origem: string;
  origemCustom: string;
  motivo: string;
  motivoCustom: string;
  pessoa_id: string;
};

interface PlanejamentoExtrasModalProps {
  isOpen: boolean;
  editingAporteIndex: number | null;
  salvandoAporte: boolean;
  novoAporte: NovoAporteFormState;
  setNovoAporte: Dispatch<SetStateAction<NovoAporteFormState>>;
  totalGuardado: number;
  pessoas: Array<{ id: string; nome: string }>;
  onClose: () => void;
  onSubmit: () => void;
}

export function PlanejamentoExtrasModal({
  isOpen,
  editingAporteIndex,
  salvandoAporte,
  novoAporte,
  setNovoAporte,
  totalGuardado,
  pessoas,
  onClose,
  onSubmit,
}: PlanejamentoExtrasModalProps) {
  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => event.target === event.currentTarget && !salvandoAporte && onClose()}
    >
      <div className="relative w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl border border-border/70 bg-card shadow-2xl animate-in zoom-in-95 duration-200 text-card-foreground overflow-hidden font-sans">
        <div className={`absolute top-0 left-0 right-0 h-1 z-10 ${novoAporte.tipo === "retirada" ? "bg-destructive" : "bg-success"}`} />

        <div className="flex items-start justify-between gap-3 p-5 sm:p-6 pb-4 border-b border-border/40 shrink-0 bg-secondary/20">
          <div className="flex items-center gap-3">
            <div
              className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 ${
                novoAporte.tipo === "retirada"
                  ? "bg-destructive/10 border-destructive/20 text-destructive"
                  : "bg-success/10 border-success/20 text-success"
              }`}
            >
              {novoAporte.tipo === "retirada" ? <TrendingDown className="h-5 w-5" /> : <Wallet className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-foreground leading-tight">
                {editingAporteIndex !== null
                  ? novoAporte.tipo === "retirada"
                    ? "Editar Retirada"
                    : "Editar Aporte Extra"
                  : novoAporte.tipo === "retirada"
                    ? "Registrar Retirada"
                    : "Adicionar Aporte Extra"}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {novoAporte.tipo === "retirada"
                  ? "Saque pontual de recursos com atualização do saldo."
                  : "Recurso pontual para acelerar sua conquista."}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors cursor-pointer"
            onClick={onClose}
            title="Fechar"
            disabled={salvandoAporte}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 custom-scrollbar flex-1">
          <div className="grid grid-cols-2 p-1 bg-secondary/50 rounded-xl border border-border/50">
            <button
              type="button"
              onClick={() => setNovoAporte((prev) => ({ ...prev, tipo: "aporte" }))}
              className={`py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                novoAporte.tipo === "aporte"
                  ? "bg-card text-success shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Plus className="h-3.5 w-3.5 text-success" />
              <span>Aporte Extra (Entrada)</span>
            </button>
            <button
              type="button"
              onClick={() => setNovoAporte((prev) => ({ ...prev, tipo: "retirada" }))}
              className={`py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                novoAporte.tipo === "retirada"
                  ? "bg-card text-destructive shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <TrendingDown className="h-3.5 w-3.5 text-destructive" />
              <span>Retirada (Saída)</span>
            </button>
          </div>

          {novoAporte.tipo === "retirada" && (
            <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-xs flex justify-between items-center text-foreground">
              <span className="text-muted-foreground">Saldo acumulado disponível:</span>
              <span className="font-semibold num">{brl(totalGuardado)}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">
                {novoAporte.tipo === "retirada" ? "Valor da retirada" : "Valor do aporte"}
              </Label>
              <MoneyInput
                variant="money"
                min={0}
                value={novoAporte.valor}
                onChange={(v) => setNovoAporte((prev) => ({ ...prev, valor: v }))}
                placeholder="0,00"
                className="h-11 w-full rounded-xl border border-border bg-background text-base font-semibold text-foreground focus:ring-2 focus:ring-accent"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">Data da movimentação</Label>
              <input
                type="date"
                value={novoAporte.data}
                onChange={(e) => setNovoAporte((prev) => ({ ...prev, data: e.target.value }))}
                className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:ring-2 focus:ring-accent outline-none"
              />
            </div>
          </div>

          {novoAporte.tipo === "retirada" ? (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">Motivo da retirada</Label>
              <select
                value={novoAporte.motivo}
                onChange={(e) => setNovoAporte((prev) => ({ ...prev, motivo: e.target.value }))}
                className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:ring-2 focus:ring-accent outline-none cursor-pointer"
              >
                {MOTIVOS_RETIRADA.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              {novoAporte.motivo === "Outro" && (
                <Input
                  placeholder="Especifique o motivo da retirada"
                  value={novoAporte.motivoCustom}
                  onChange={(e) => setNovoAporte((prev) => ({ ...prev, motivoCustom: e.target.value }))}
                  className="h-10 mt-2 rounded-xl text-sm"
                />
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">Origem do recurso</Label>
              <select
                value={novoAporte.origem}
                onChange={(e) => setNovoAporte((prev) => ({ ...prev, origem: e.target.value }))}
                className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:ring-2 focus:ring-accent outline-none cursor-pointer"
              >
                {ORIGENS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
              {novoAporte.origem === "Outro" && (
                <Input
                  placeholder="Especifique a origem (ex: Restituição IR)"
                  value={novoAporte.origemCustom}
                  onChange={(e) => setNovoAporte((prev) => ({ ...prev, origemCustom: e.target.value }))}
                  className="h-10 mt-2 rounded-xl text-sm"
                />
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">
              {novoAporte.tipo === "retirada" ? "Titular da retirada" : "Quem contribuiu?"}
            </Label>
            <div className="flex flex-wrap gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setNovoAporte((prev) => ({ ...prev, pessoa_id: "" }))}
                className={`rounded-xl px-3.5 py-2 text-xs font-medium transition-all cursor-pointer ${
                  novoAporte.pessoa_id === ""
                    ? "bg-primary text-primary-foreground shadow-xs ring-1 ring-primary font-semibold"
                    : "bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground border border-border/50"
                }`}
              >
                Conjunto
              </button>
              {pessoas.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setNovoAporte((prev) => ({ ...prev, pessoa_id: p.id }))}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium transition-all cursor-pointer ${
                    novoAporte.pessoa_id === p.id
                      ? "bg-primary text-primary-foreground shadow-xs ring-1 ring-primary font-semibold"
                      : "bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground border border-border/50"
                  }`}
                >
                  {p.nome.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 p-4 sm:p-5 border-t border-border/40 bg-secondary/15 shrink-0">
          <Button
            type="button"
            variant="outline"
            className="flex-1 h-11 rounded-xl font-medium border-border/70 hover:bg-secondary/80 cursor-pointer"
            onClick={onClose}
            disabled={salvandoAporte}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={onSubmit}
            disabled={salvandoAporte || !novoAporte.valor || Number(novoAporte.valor) <= 0}
            className={`flex-1 h-11 rounded-xl font-semibold shadow-xs disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer ${
              novoAporte.tipo === "retirada"
                ? "bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                : "bg-success hover:bg-success/90 text-success-foreground"
            }`}
          >
            {salvandoAporte ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin-smooth" />
                <span>Calculando...</span>
              </>
            ) : (
              <>
                {novoAporte.tipo === "retirada" ? <TrendingDown className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                <span>
                  {editingAporteIndex !== null
                    ? "Salvar alterações"
                    : novoAporte.tipo === "retirada"
                      ? "Confirmar retirada"
                      : "Adicionar aporte"}
                </span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
