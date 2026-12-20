"use client";

import { useEffect } from "react";

let scrollLockCount = 0;
let previousOverflow = "";
let nextModalId = 0;
const modalStack: number[] = [];
const modalStackListeners = new Set<() => void>();
let modalStackVersion = 0;

function notifyModalStack() {
  modalStackVersion += 1;
  modalStackListeners.forEach((listener) => listener());
}

export function subscribeToModalStack(listener: () => void) {
  modalStackListeners.add(listener);
  return () => modalStackListeners.delete(listener);
}

export function getModalLayer(modalId: number | null) {
  return Math.max(0, modalId === null ? 0 : modalStack.indexOf(modalId));
}

export function getModalStackVersion() {
  return modalStackVersion;
}

export function registerModal() {
  const modalId = ++nextModalId;
  return registerModalId(modalId);
}

export function createModalId() {
  return ++nextModalId;
}

export function registerModalId(modalId: number) {
  modalStack.push(modalId);
  notifyModalStack();
  return { modalId, layer: modalStack.length - 1 };
}

export function unregisterModal(modalId: number) {
  const index = modalStack.indexOf(modalId);
  if (index !== -1) {
    modalStack.splice(index, 1);
    notifyModalStack();
  }
}

export function isTopModal(modalId: number | null) {
  return modalId !== null && modalStack.at(-1) === modalId;
}

export function lockModalScroll() {
  if (scrollLockCount === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  scrollLockCount += 1;
}

export function unlockModalScroll() {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.body.style.overflow = previousOverflow;
  }
}

export function useModalAccessibility(
  onClose: () => void,
  disabled = false
) {
  useEffect(() => {
    if (disabled) return;

    lockModalScroll();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      unlockModalScroll();
    };
  }, [onClose, disabled]);
}
