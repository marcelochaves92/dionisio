"use client";

import type { PendingConfirmation } from "@/agent/types";

interface ConfirmDialogProps {
  pending: PendingConfirmation;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export function ConfirmDialog({
  pending,
  onConfirm,
  onCancel,
  loading,
}: ConfirmDialogProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center">
      <div className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-xl sm:p-6">
        <div className="mb-4 flex items-start gap-3">
          <span className="text-2xl">⚠️</span>
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">
              Confirmar operação destrutiva
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Esta ação é irreversível. Revise os detalhes antes de confirmar.
            </p>
          </div>
        </div>

        <div className="mb-4 space-y-2 rounded-lg bg-zinc-50 p-3 text-sm">
          <p>
            <span className="font-medium text-zinc-700">Operação:</span>{" "}
            <code className="text-violet-700">{pending.toolName}</code>
          </p>
          <pre className="max-h-40 overflow-auto rounded bg-white p-2 text-xs text-zinc-700">
            {JSON.stringify(pending.arguments, null, 2)}
          </pre>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
          >
            {loading ? "Executando..." : "Confirmar"}
          </button>
        </div>
      </div>
    </div>
  );
}
