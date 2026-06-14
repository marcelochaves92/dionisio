"use client";

import type { ToolCallRecord } from "@/agent/types";

interface ToolCallCardProps {
  toolCall: ToolCallRecord;
}

export function ToolCallCard({ toolCall }: ToolCallCardProps) {
  const statusLabel = {
    pending: "Pendente",
    executed: toolCall.success ? "Sucesso" : "Erro",
    awaiting_confirmation: "Aguardando confirmação",
    cancelled: "Cancelada",
  }[toolCall.status ?? "executed"];

  const statusColor =
    toolCall.status === "awaiting_confirmation"
      ? "text-amber-700 bg-amber-50 border-amber-200"
      : toolCall.success === false
        ? "text-red-700 bg-red-50 border-red-200"
        : "text-emerald-700 bg-emerald-50 border-emerald-200";

  return (
    <details className="rounded-lg border border-zinc-200 bg-zinc-50 text-sm">
      <summary className="cursor-pointer px-3 py-2 font-medium text-zinc-800">
        <span className="font-mono text-xs text-violet-700">{toolCall.name}</span>
        {toolCall.destructive && (
          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">
            destrutiva
          </span>
        )}
        <span
          className={`ml-2 inline-block rounded border px-1.5 py-0.5 text-xs ${statusColor}`}
        >
          {statusLabel}
        </span>
      </summary>
      <div className="space-y-2 border-t border-zinc-200 px-3 py-2">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Parâmetros
          </p>
          <pre className="overflow-x-auto rounded bg-white p-2 text-xs text-zinc-700">
            {JSON.stringify(toolCall.arguments, null, 2)}
          </pre>
        </div>
        {toolCall.result !== undefined && (
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Resultado
            </p>
            <pre className="max-h-48 overflow-auto rounded bg-white p-2 text-xs text-zinc-700">
              {JSON.stringify(toolCall.result, null, 2)}
            </pre>
          </div>
        )}
        {toolCall.error && (
          <p className="text-xs text-red-600">Erro: {toolCall.error}</p>
        )}
      </div>
    </details>
  );
}
