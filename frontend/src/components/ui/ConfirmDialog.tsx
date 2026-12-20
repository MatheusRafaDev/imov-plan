"use client";

import { type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/Modal";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description: ReactNode;
  consequence?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "default" | "danger" | "success";
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  requireText?: string;
}

function ConfirmDialogContent({ open, onClose, title, description, consequence, confirmLabel, cancelLabel = "Cancelar", tone = "default", loading = false, onConfirm, requireText }: ConfirmDialogProps) {
  const [typedText, setTypedText] = useState("");
  const cancelRef = useRef<HTMLButtonElement>(null);
  const destructive = tone === "danger";
  const canConfirm = !requireText || typedText === requireText;

  return <Modal open={open} onClose={onClose} title={title} description={description} tone={tone} dismissible={!loading} initialFocusRef={destructive ? cancelRef : undefined} footer={
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button ref={cancelRef} type="button" variant="outline" onClick={onClose} disabled={loading}>{cancelLabel}</Button>
      <Button type="button" variant={destructive ? "destructive" : "default"} onClick={() => void onConfirm()} disabled={loading || !canConfirm}>{loading ? "Aguarde…" : confirmLabel}</Button>
    </div>
  }>
    <div className="space-y-4">
      {consequence && <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-foreground">{consequence}</div>}
      {requireText && <label className="block text-sm font-medium text-foreground">Para confirmar, digite <strong>{requireText}</strong><input value={typedText} onChange={(event) => setTypedText(event.target.value)} className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3 text-foreground outline-none focus:ring-2 focus:ring-ring" autoComplete="off" /></label>}
    </div>
  </Modal>;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  return <ConfirmDialogContent key={props.open ? "open" : "closed"} {...props} />;
}
