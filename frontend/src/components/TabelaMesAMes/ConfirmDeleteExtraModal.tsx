"use client";

import { createPortal } from "react-dom";
import { AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brl } from "@/lib/finance";

export interface ConfirmDeleteExtraModalProps {
  extra: {
    index: number;
    origem: string;
    valor: number;
    pessoaNome?: string;
    data?: string;
    tipo?: "aporte" | "retirada";
  } | null;
  excluindo: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteExtraModal({
  extra,
  excluindo,
  onCancel,
  onConfirm,
}: ConfirmDeleteExtraModalProps) {
  if (!extra || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-background/70 backdrop-blur-[2px] animate-modal-backdrop"
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => event.target === event.currentTarget && !excluindo && onCancel()}
    >
      <div className="relative w-full max-w-md rounded-2xl border border-border/70 bg-white dark:bg-card p-6 shadow-2xl animate-in zoom-in-95 duration-200 text-card-foreground overflow-hidden font-sans">
        <div className="absolute top-0 left-0 right-0 h-1 bg-destructive" />

        <button
          type="button"
          onClick={() => !excluindo && onCancel()}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
          title="Fechar"
          disabled={excluindo}
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-start gap-4 pt-1">
          <div className="h-12 w-12 shrink-0 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive flex items-center justify-center shadow-xs">
            <Trash2 className="h-6 w-6" />
          </div>
          <div className="flex-1 min-w-0 pr-6">
            <h3 className="font-display text-xl font-semibold text-foreground tracking-tight">
              {extra.tipo === "retirada" ? "Excluir retirada?" : "Excluir aporte extra?"}
            </h3>
            <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">
              Tem certeza que deseja excluir {extra.tipo === "retirada" ? "a retirada" : "o aporte"} de{" "}
              <strong className="text-foreground font-semibold">{brl(extra.valor)}</strong> ({extra.origem}
              {extra.pessoaNome ? ` · ${extra.pessoaNome}` : ""})?
            </p>
          </div>
        </div>

        <div className="mt-4 p-3 rounded-xl bg-destructive/5 border border-destructive/15 text-xs text-destructive/90 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-destructive" />
          <span className="leading-relaxed">
            O saldo acumulado e as projeções do planejamento serão recalculados automaticamente.
          </span>
        </div>

        <div className="flex items-center gap-3 mt-6">
          <Button
            type="button"
            variant="outline"
            className="flex-1 h-11 rounded-xl font-medium border-border/70 hover:bg-secondary/80"
            onClick={onCancel}
            disabled={excluindo}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="flex-1 h-11 rounded-xl font-medium shadow-sm hover:opacity-95 flex items-center justify-center gap-2"
            onClick={onConfirm}
            disabled={excluindo}
          >
            {excluindo ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin-smooth" />
                <span>Recalculando...</span>
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4" />
                <span>Sim, excluir</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
