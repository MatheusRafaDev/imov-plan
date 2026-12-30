"use client";

import { createPortal } from "react-dom";
import { AlertCircle, Loader2, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brl, type Aporte } from "@/lib/finance";

interface ConfirmDeletePlanejamentoExtraModalProps {
  extraParaExcluir: { index: number; aporte: Aporte } | null;
  excluindoAporte: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeletePlanejamentoExtraModal({
  extraParaExcluir,
  excluindoAporte,
  onCancel,
  onConfirm,
}: ConfirmDeletePlanejamentoExtraModalProps) {
  if (!extraParaExcluir || typeof document === "undefined") return null;

  const isRetirada =
    extraParaExcluir.aporte.tipo === "retirada" || Number(extraParaExcluir.aporte.valor) < 0;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => event.target === event.currentTarget && !excluindoAporte && onCancel()}
    >
      <div className="relative w-full max-w-md rounded-2xl border border-border/70 bg-white dark:bg-card p-6 shadow-2xl animate-in zoom-in-95 duration-200 text-card-foreground overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-destructive" />
        <button
          type="button"
          onClick={() => !excluindoAporte && onCancel()}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
          title="Fechar"
          disabled={excluindoAporte}
        >
          <X className="h-4 w-4" />
        </button>
        <div className="flex items-start gap-4 pt-1">
          <div className="h-12 w-12 shrink-0 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive flex items-center justify-center shadow-xs">
            <Trash2 className="h-6 w-6" />
          </div>
          <div className="flex-1 min-w-0 pr-6">
            <h3 className="font-display text-xl font-semibold text-foreground tracking-tight">
              {isRetirada ? "Excluir retirada?" : "Excluir aporte extra?"}
            </h3>
            <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">
              Tem certeza que deseja excluir {isRetirada ? "a retirada" : "o aporte"} de{" "}
              <strong className="text-foreground font-semibold">{brl(Math.abs(Number(extraParaExcluir.aporte.valor)))}</strong> (
              {extraParaExcluir.aporte.motivo || extraParaExcluir.aporte.origem})?
            </p>
          </div>
        </div>
        <div className="mt-4 p-3 rounded-xl bg-destructive/5 border border-destructive/15 text-xs text-destructive/90 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-destructive" />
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
            disabled={excluindoAporte}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="flex-1 h-11 rounded-xl font-medium shadow-sm hover:opacity-95 flex items-center justify-center gap-2"
            onClick={onConfirm}
            disabled={excluindoAporte}
          >
            {excluindoAporte ? (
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
