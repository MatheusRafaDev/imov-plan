"use client";

import { type ReactNode, type RefObject, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { createModalId, getModalLayer, getModalStackVersion, isTopModal, lockModalScroll, registerModalId, subscribeToModalStack, unregisterModal, unlockModalScroll } from "@/hooks/useModalAccessibility";

type ModalSize = "sm" | "md" | "lg";
type ModalTone = "default" | "danger" | "success";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  size?: ModalSize;
  tone?: ModalTone;
  dismissible?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

const sizeClasses: Record<ModalSize, string> = {
  sm: "sm:max-w-md",
  md: "sm:max-w-xl",
  lg: "sm:max-w-3xl",
};

const toneClasses: Record<ModalTone, string> = {
  default: "bg-accent",
  danger: "bg-destructive",
  success: "bg-success",
};

const focusableSelector = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled])', 'select:not([disabled])',
  'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
].join(",");

export function Modal({
  open, onClose, title, description, size = "md", tone = "default", dismissible = true,
  initialFocusRef, footer, children, className,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const backdropMouseDown = useRef(false);
  const [modalId] = useState(createModalId);
  const stackVersion = useSyncExternalStore(subscribeToModalStack, getModalStackVersion, () => 0);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const registration = registerModalId(modalId);
    lockModalScroll();
    const timer = window.setTimeout(() => {
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(focusableSelector) ?? []);
      const target = initialFocusRef?.current
        ?? focusable.find((element) => element.getAttribute("aria-label") !== "Fechar")
        ?? dialogRef.current;
      target?.focus();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      unlockModalScroll();
      unregisterModal(registration.modalId);
      openerRef.current?.focus();
    };
  }, [open, initialFocusRef, modalId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopModal(modalId)) return;
      if (event.key === "Escape" && dismissible) {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(focusableSelector) ?? []);
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [dismissible, modalId, onClose, open]);

  if (!open || typeof document === "undefined") return null;

  void stackVersion;
  const layer = getModalLayer(modalId);

  return createPortal(
    <div
      className="fixed inset-0 flex items-end bg-background/70 backdrop-blur-[2px] p-0 animate-modal-backdrop sm:items-center sm:justify-center sm:p-4"
      style={{ zIndex: layer === 0 ? "var(--z-modal)" : `calc(var(--z-modal-nested) + ${layer - 1})` }}
      onMouseDown={(event) => { backdropMouseDown.current = event.target === event.currentTarget; }}
      onMouseUp={(event) => {
        if (dismissible && isTopModal(modalId) && backdropMouseDown.current && event.target === event.currentTarget) onClose();
        backdropMouseDown.current = false;
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[calc(100dvh-1rem)] w-full flex-col overflow-hidden rounded-t-[1.25rem] bg-card text-card-foreground shadow-elevated animate-modal-box sm:max-h-[calc(100dvh-2rem)] sm:rounded-[var(--radius)]",
          sizeClasses[size], className,
        )}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className={cn("h-1 w-full shrink-0", toneClasses[tone])} aria-hidden="true" />
        <header className="flex shrink-0 items-start gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-semibold text-foreground">{title}</h2>
            {description && <p id={descriptionId} className="mt-1 text-sm text-muted-foreground">{description}</p>}
          </div>
          {dismissible && <button type="button" onClick={onClose} aria-label="Fechar" className="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X className="h-5 w-5" /></button>}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">{children}</div>
        {footer && <footer className="shrink-0 border-t border-border bg-card px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-4">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}
