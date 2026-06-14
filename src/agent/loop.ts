import { buildSystemPrompt } from "./prompts";
import type {
  AgentMessage,
  AgentRunOptions,
  AgentRunResult,
  ToolCallRecord,
} from "./types";
import {
  chatCompletion,
  type ChatMessage,
  type ToolCall,
} from "@/lib/openrouter";
import { executeTool } from "@/tools/executor";
import {
  getOpenAiTools,
  getToolRegistry,
  validateToolArguments,
} from "@/tools/registry";

const MAX_ITERATIONS = 10;

function parseArguments(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function toDisplayMessages(
  history: AgentMessage[],
  assistantContent: string,
  toolCalls: ToolCallRecord[],
): AgentMessage[] {
  return [
    ...history,
    {
      role: "assistant",
      content: assistantContent,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
    },
  ];
}

function buildInternalHistory(
  history: AgentMessage[],
  systemPrompt: string,
): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: "system", content: systemPrompt }];

  for (const msg of history) {
    messages.push({ role: msg.role, content: msg.content });
  }

  return messages;
}

function findPendingToolCall(
  messages: ChatMessage[],
  toolCallId: string,
): ToolCall | undefined {
  for (const msg of [...messages].reverse()) {
    if (msg.role === "assistant" && msg.tool_calls) {
      const found = msg.tool_calls.find((tc) => tc.id === toolCallId);
      if (found) return found;
    }
  }
  return undefined;
}

async function processToolCalls(
  toolCalls: ToolCall[],
  internalMessages: ChatMessage[],
  displayToolCalls: ToolCallRecord[],
  history: AgentMessage[],
  registry: Awaited<ReturnType<typeof getToolRegistry>>,
  assistantContent: string | null,
): Promise<AgentRunResult | null> {
  for (const call of toolCalls) {
    const tool = registry.get(call.function.name);
    if (!tool) {
      const errorPayload = {
        success: false,
        error: `Ferramenta desconhecida: ${call.function.name}`,
      };

      displayToolCalls.push({
        id: call.id,
        name: call.function.name,
        arguments: parseArguments(call.function.arguments),
        destructive: false,
        result: errorPayload,
        success: false,
        error: errorPayload.error,
        status: "executed",
      });

      internalMessages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(errorPayload),
      });
      continue;
    }

    const args = parseArguments(call.function.arguments);

    if (tool.destructive) {
      displayToolCalls.push({
        id: call.id,
        name: tool.operationId,
        arguments: args,
        destructive: true,
        status: "awaiting_confirmation",
      });

      return {
        status: "pending_confirmation",
        messages: toDisplayMessages(
          history,
          assistantContent ??
            "Preciso da sua confirmação para executar uma operação destrutiva.",
          displayToolCalls,
        ),
        assistantMessage:
          assistantContent ??
          "Preciso da sua confirmação para executar uma operação destrutiva.",
        pendingConfirmation: {
          toolCallId: call.id,
          toolName: tool.operationId,
          arguments: args,
          description: tool.openAiTool.function.description,
        },
        internalMessages,
      };
    }

    const validationError = validateToolArguments(tool, args);
    const result = validationError
      ? {
          success: false,
          status: 400,
          error: validationError,
          data: { error: validationError, code: "validation_error" },
        }
      : await executeTool(tool, args);

    displayToolCalls.push({
      id: call.id,
      name: tool.operationId,
      arguments: args,
      destructive: false,
      result: result.data,
      success: result.success,
      error: result.error,
      status: "executed",
    });

    internalMessages.push({
      role: "tool",
      tool_call_id: call.id,
      content: JSON.stringify({
        success: result.success,
        status: result.status,
        data: result.data,
        error: result.error,
      }),
    });
  }

  return null;
}

async function runLoop(
  internalMessages: ChatMessage[],
  history: AgentMessage[],
  displayToolCalls: ToolCallRecord[],
  tools: Awaited<ReturnType<typeof getOpenAiTools>>,
  registry: Awaited<ReturnType<typeof getToolRegistry>>,
): Promise<AgentRunResult> {
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const assistant = await chatCompletion({
      messages: internalMessages,
      tools,
    });

    if (assistant.tool_calls?.length) {
      internalMessages.push({
        role: "assistant",
        content: assistant.content,
        tool_calls: assistant.tool_calls,
      });

      const pending = await processToolCalls(
        assistant.tool_calls,
        internalMessages,
        displayToolCalls,
        history,
        registry,
        assistant.content,
      );

      if (pending) return pending;
      continue;
    }

    const content =
      assistant.content ??
      "Não consegui formular uma resposta. Pode reformular o pedido?";

    return {
      status: "complete",
      messages: toDisplayMessages(history, content, displayToolCalls),
      assistantMessage: content,
      internalMessages,
    };
  }

  return {
    status: "error",
    messages: history,
    error: `Limite de ${MAX_ITERATIONS} iterações atingido.`,
    internalMessages,
  };
}

export async function runAgent(
  options: AgentRunOptions,
): Promise<AgentRunResult> {
  const registry = await getToolRegistry();
  const tools = await getOpenAiTools();
  const systemPrompt = buildSystemPrompt();

  const history = options.history ?? [];
  const displayToolCalls: ToolCallRecord[] = [];

  const internalMessages: ChatMessage[] =
    options.internalMessages ??
    buildInternalHistory(history, systemPrompt);

  if (!options.internalMessages && options.userMessage) {
    const last = history.at(-1);
    const userAlreadyInHistory =
      last?.role === "user" && last.content === options.userMessage;
    if (!userAlreadyInHistory) {
      internalMessages.push({ role: "user", content: options.userMessage });
    }
  }

  if (options.confirmDestructive) {
    const { toolCallId, confirmed } = options.confirmDestructive;

    if (!confirmed) {
      internalMessages.push({
        role: "tool",
        tool_call_id: toolCallId,
        content: JSON.stringify({
          cancelled: true,
          message: "Operação destrutiva cancelada pelo operador.",
        }),
      });

      return runLoop(
        internalMessages,
        history,
        displayToolCalls,
        tools,
        registry,
      );
    }

    const pendingCall = findPendingToolCall(internalMessages, toolCallId);
    if (!pendingCall) {
      return {
        status: "error",
        messages: history,
        error: "Tool call pendente não encontrada.",
        internalMessages,
      };
    }

    const tool = registry.get(pendingCall.function.name);
    if (!tool) {
      return {
        status: "error",
        messages: history,
        error: `Ferramenta desconhecida: ${pendingCall.function.name}`,
        internalMessages,
      };
    }

    const args = parseArguments(pendingCall.function.arguments);
    const result = await executeTool(tool, args);

    displayToolCalls.push({
      id: pendingCall.id,
      name: tool.operationId,
      arguments: args,
      destructive: true,
      result: result.data,
      success: result.success,
      error: result.error,
      status: "executed",
    });

    internalMessages.push({
      role: "tool",
      tool_call_id: pendingCall.id,
      content: JSON.stringify({
        success: result.success,
        status: result.status,
        data: result.data,
        error: result.error,
      }),
    });

    return runLoop(
      internalMessages,
      history,
      displayToolCalls,
      tools,
      registry,
    );
  }

  return runLoop(
    internalMessages,
    history,
    displayToolCalls,
    tools,
    registry,
  );
}
