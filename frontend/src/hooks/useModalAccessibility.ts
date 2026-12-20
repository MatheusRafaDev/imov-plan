"use client";

import { useEffect } from "react";

let scrollLockCount = 0;
let previousOverflow = "";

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
