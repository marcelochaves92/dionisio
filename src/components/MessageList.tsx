"use client";

import type { AgentMessage, ToolCallRecord } from "@/agent/types";
import { ToolCallCard } from "./ToolCallCard";

function visibleToolCalls(toolCalls: ToolCallRecord[]): ToolCallRecord[] {
  const byName = new Map<string, ToolCallRecord[]>();

  for (const tc of toolCalls) {
    const list = byName.get(tc.name) ?? [];
    list.push(tc);
    byName.set(tc.name, list);
  }

  const visible: ToolCallRecord[] = [];
  for (const calls of byName.values()) {
    const success = calls.find((c) => c.success);
    visible.push(success ?? calls[calls.length - 1]);
  }

  return visible;
}

interface MessageListProps {
  messages: AgentMessage[];
  examplePrompts?: string[];
  onExampleClick?: (prompt: string) => void;
  loading?: boolean;
}

export function MessageList({
  messages,
  examplePrompts = [],
  onExampleClick,
  loading,
}: MessageListProps) {
  if (messages.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center overflow-y-auto px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <div className="w-full max-w-5xl text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-100 text-2xl">
            ✦
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-800 lg:text-3xl">
            Como posso ajudar hoje?
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-base text-zinc-500">
            Peça operações em linguagem natural — reservas, clientes, campanhas,
            cardápio e mais. O agente encadeia múltiplas chamadas à API quando
            necessário.
          </p>

          {examplePrompts.length > 0 && (
            <div className="mt-10 grid w-full gap-3 sm:grid-cols-2">
              {examplePrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={loading}
                  onClick={() => onExampleClick?.(prompt)}
                  className="rounded-xl border border-zinc-200 bg-white px-5 py-4 text-left text-sm text-zinc-700 shadow-sm transition hover:border-violet-200 hover:bg-violet-50/50 hover:text-violet-900 disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 pb-4 sm:gap-6 sm:pb-6">
        {messages.map((message, index) => (
          <div
            key={index}
            className={`flex w-full ${message.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`${
                message.role === "user"
                  ? "max-w-[min(100%,85%)] rounded-2xl bg-violet-600 px-4 py-3 text-white sm:max-w-[min(100%,42rem)] sm:px-5 sm:py-4"
                  : "w-full max-w-full rounded-2xl border border-zinc-200/80 bg-white px-4 py-3 text-zinc-800 shadow-sm sm:px-5 sm:py-4"
              }`}
            >
              {message.role === "assistant" && (
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-violet-600">
                  Assistente
                </p>
              )}
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed sm:text-base">
                {message.content}
              </p>
              {message.toolCalls && message.toolCalls.length > 0 && (
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {visibleToolCalls(message.toolCalls).map((tc) => (
                    <ToolCallCard key={tc.id} toolCall={tc} />
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
