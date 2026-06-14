"use client";

import { useCallback, useRef, useState } from "react";
import type {
  AgentMessage,
  AgentRunResult,
  PendingConfirmation,
} from "@/agent/types";
import type { ChatMessage } from "@/lib/openrouter";
import { ConfirmDialog } from "./ConfirmDialog";
import { MessageList } from "./MessageList";

const EXAMPLE_PROMPTS = [
  "Quantas reservas temos pra hoje à noite?",
  "Remarca a reserva do João de quinta pra sábado",
  "Lista clientes que gastaram mais de R$500 no último mês",
  "Cria campanha de reativação com cupom de 15%",
];

export function Chat() {
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmation | null>(null);

  const internalMessagesRef = useRef<ChatMessage[] | undefined>(undefined);
  const historyRef = useRef<AgentMessage[]>([]);

  const applyResult = useCallback((result: AgentRunResult) => {
    if (result.internalMessages) {
      internalMessagesRef.current = result.internalMessages;
    }

    if (
      result.status === "pending_confirmation" &&
      result.pendingConfirmation
    ) {
      setPendingConfirmation(result.pendingConfirmation);
      if (result.messages.length > 0) {
        setMessages(result.messages);
        historyRef.current = result.messages;
      }
      return;
    }

    setPendingConfirmation(null);

    if (result.status === "error") {
      setError(result.error ?? "Erro desconhecido.");
      return;
    }

    if (result.messages.length > 0) {
      setMessages(result.messages);
      historyRef.current = result.messages;
    }
  }, []);

  const sendRequest = useCallback(
    async (body: Record<string, unknown>) => {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        const result = (await response.json()) as AgentRunResult & {
          error?: string;
        };

        if (!response.ok) {
          throw new Error(result.error ?? `HTTP ${response.status}`);
        }

        applyResult(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Falha na requisição.");
      } finally {
        setLoading(false);
      }
    },
    [applyResult],
  );

  const submitMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || loading) return;

      const userMessage: AgentMessage = { role: "user", content: trimmed };
      const nextHistory = [...historyRef.current, userMessage];
      setMessages(nextHistory);
      historyRef.current = nextHistory;
      setInput("");

      let internalMessages: ChatMessage[] | undefined;
      if (internalMessagesRef.current) {
        internalMessages = [
          ...internalMessagesRef.current,
          { role: "user", content: trimmed },
        ];
      }

      await sendRequest({
        message: trimmed,
        history: historyRef.current,
        internalMessages,
      });
    },
    [loading, sendRequest],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitMessage(input);
  };

  const handleConfirm = async (confirmed: boolean) => {
    if (!pendingConfirmation || loading) return;

    await sendRequest({
      history: historyRef.current,
      internalMessages: internalMessagesRef.current,
      confirmDestructive: {
        toolCallId: pendingConfirmation.toolCallId,
        confirmed,
      },
    });
  };

  return (
    <div className="flex h-full min-h-0 w-full max-w-full flex-col overflow-hidden bg-zinc-50">
      <header className="shrink-0 border-b border-zinc-200/80 bg-white/95 px-4 py-3 backdrop-blur-sm sm:px-6 sm:py-4 lg:px-10">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight text-violet-950 sm:text-xl lg:text-2xl">
              Agente Assistente Dionísio
            </h1>
            <p className="truncate text-xs text-zinc-500 sm:text-sm">
              Copilot interno para operações do CRM
            </p>
          </div>
          <div className="hidden shrink-0 items-center gap-2 rounded-full border border-violet-100 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-700 sm:flex">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            61 operações
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-hidden">
        <MessageList
          messages={messages}
          examplePrompts={EXAMPLE_PROMPTS}
          onExampleClick={submitMessage}
          loading={loading}
        />
      </div>

      <div className="shrink-0 border-t border-zinc-200/80 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-4 lg:px-10">
        {error && (
          <div className="mx-auto mb-3 max-w-6xl rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="mx-auto w-full max-w-6xl"
        >
          <div className="flex items-stretch gap-2 sm:gap-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="O que precisa fazer?"
              disabled={loading || !!pendingConfirmation}
              className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100 disabled:opacity-60 sm:rounded-2xl sm:px-5 sm:py-3.5 sm:text-base"
            />
            <button
              type="submit"
              disabled={loading || !input.trim() || !!pendingConfirmation}
              className="shrink-0 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-violet-700 disabled:opacity-50 sm:rounded-2xl sm:px-6 sm:py-3.5 sm:text-sm"
            >
              {loading ? "…" : "Enviar"}
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-zinc-400 sm:text-xs">
            Operações destrutivas exigem confirmação explícita
          </p>
        </form>
      </div>

      {pendingConfirmation && (
        <ConfirmDialog
          pending={pendingConfirmation}
          onConfirm={() => handleConfirm(true)}
          onCancel={() => handleConfirm(false)}
          loading={loading}
        />
      )}
    </div>
  );
}
