"use client";

import { useEffect } from "react";

import { CloseIcon } from "./Icons";

export type ToastState = {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
};

type ToastProps = {
  toast: ToastState | null;
  onDismiss: (id: number) => void;
};

export default function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => onDismiss(toast.id), toast.actionLabel ? 6500 : 3200);
    return () => window.clearTimeout(timeout);
  }, [toast, onDismiss]);

  if (!toast) return null;

  return (
    <div className="toast" role="status" aria-live="polite" key={toast.id}>
      <span>{toast.message}</span>
      {toast.actionLabel && toast.onAction ? (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            toast.onAction?.();
            onDismiss(toast.id);
          }}
        >
          {toast.actionLabel}
        </button>
      ) : null}
      <button
        type="button"
        className="toast-close"
        aria-label="Закрыть уведомление"
        onClick={() => onDismiss(toast.id)}
      >
        <CloseIcon size={14} />
      </button>
    </div>
  );
}
