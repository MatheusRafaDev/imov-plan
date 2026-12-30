"use client";

import React from "react";
import { ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { brl, formatBrlCompact } from "@/lib/finance";

export type BreakdownType = "aporte" | "acumulado";
export type ExpandedBreakdown = { mes: number; tipo: BreakdownType } | { mes: "total"; tipo: BreakdownType };

export const ModalLoadingFallback = () => (
  <div className="fixed inset-0 z-[60] grid place-items-center bg-background/60 backdrop-blur-[2px] p-4 animate-modal-backdrop" role="status" aria-label="Carregando janela">
    <div className="rounded-xl bg-card p-5 shadow-xl">
      <Loader2 className="h-6 w-6 animate-spin text-accent" />
    </div>
  </div>
);

export function BreakdownToggle({
  value,
  label,
  expanded,
  onClick,
  className = "",
}: {
  value: number;
  label: string;
  expanded: boolean;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-label={`${expanded ? "Ocultar" : "Ver"} ${label} por pessoa`}
      title={`${expanded ? "Ocultar" : "Ver"} valor separado por pessoa`}
      onClick={onClick}
      className={`inline-flex items-center justify-end gap-0.5 sm:gap-1 rounded-md px-1 sm:px-1.5 py-0.5 sm:py-1 text-right font-medium text-foreground hover:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${className}`}
    >
      <span className="hidden sm:inline">{brl(value)}</span>
      <span className="sm:hidden">{formatBrlCompact(value)}</span>
      {expanded ? <ChevronUp className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 opacity-70" /> : <ChevronDown className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 opacity-70" />}
    </button>
  );
}

export function BreakdownDetails({
  items,
  title,
  onItemDoubleClick,
}: {
  items: { id: string; nome: string; valor: number; editado?: boolean }[];
  title: string;
  onItemDoubleClick?: (id: string) => void;
}) {
  return (
    <div className="rounded-xl border border-border/60 bg-card p-2.5 sm:p-3 shadow-soft w-fit max-w-full">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
      <div className="flex flex-wrap gap-2">
        {items.map(item => (
          <div
            key={item.id}
            onDoubleClick={onItemDoubleClick ? () => onItemDoubleClick(item.id) : undefined}
            title={onItemDoubleClick ? `Duplo clique para editar o valor de ${item.nome}` : undefined}
            className={`inline-flex items-center gap-2 rounded-lg bg-secondary/40 hover:bg-secondary/70 border border-border/50 px-2.5 py-1.5 text-xs transition-colors ${onItemDoubleClick ? "cursor-pointer" : ""}`}
          >
            <span className="text-muted-foreground font-medium flex items-center gap-1">
              <span>{item.nome}</span>
              {item.editado && <span className="rounded bg-accent/10 px-1 py-0.5 text-[9px] font-semibold text-accent">ajustado</span>}
              <span>:</span>
            </span>
            <span className="shrink-0 font-bold text-foreground num">{brl(item.valor)}</span>
          </div>
        ))}
      </div>
      {onItemDoubleClick && <p className="mt-2 text-[10px] text-muted-foreground">Dê um duplo clique em um valor para editar.</p>}
    </div>
  );
}

export function Th({ children, right, className = "" }: { children?: React.ReactNode; right?: boolean; className?: string }) {
  return <th className={`px-1.5 sm:px-3.5 py-2 sm:py-3 text-[11px] sm:text-xs font-medium text-muted-foreground whitespace-nowrap select-none ${right ? "text-right" : "text-left"} ${className}`}>{children}</th>;
}

export function Td({
  children,
  right,
  className = "",
  suppressHydrationWarning,
  onDoubleClick,
  title,
  ...rest
}: React.TdHTMLAttributes<HTMLTableCellElement> & {
  children?: React.ReactNode;
  right?: boolean;
  className?: string;
  suppressHydrationWarning?: boolean;
}) {
  return (
    <td
      suppressHydrationWarning={suppressHydrationWarning}
      onDoubleClick={onDoubleClick}
      title={title}
      className={`px-1.5 sm:px-3 py-2 sm:py-3 num text-xs sm:text-sm text-foreground whitespace-nowrap ${right ? "text-right" : "text-left"} ${className}`}
      {...rest}
    >
      {children}
    </td>
  );
}
