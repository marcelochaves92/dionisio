import type { ChatMessage } from "@/lib/openrouter";

export interface ToolCallRecord {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  destructive?: boolean;
  result?: unknown;
  success?: boolean;
  error?: string;
  status?: "pending" | "executed" | "awaiting_confirmation" | "cancelled";
}

export interface AgentMessage {
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolCallRecord[];
}

export interface PendingConfirmation {
  toolCallId: string;
  toolName: string;
  arguments: Record<string, unknown>;
  description?: string;
}

export interface AgentRunOptions {
  userMessage: string;
  history?: AgentMessage[];
  internalMessages?: ChatMessage[];
  confirmDestructive?: {
    toolCallId: string;
    confirmed: boolean;
  };
}

export type AgentRunStatus =
  | "complete"
  | "pending_confirmation"
  | "error";

export interface AgentRunResult {
  status: AgentRunStatus;
  messages: AgentMessage[];
  assistantMessage?: string;
  pendingConfirmation?: PendingConfirmation;
  internalMessages?: ChatMessage[];
  error?: string;
}
