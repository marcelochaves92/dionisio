import { getEnv } from "./env";

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
}

export interface ToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

interface OpenRouterChoice {
  message: {
    role: string;
    content: string | null;
    tool_calls?: ToolCall[];
  };
  finish_reason: string;
}

interface OpenRouterResponse {
  choices: OpenRouterChoice[];
  error?: {
    message: string;
    metadata?: { raw?: string; provider_name?: string };
  };
}

export async function chatCompletion(params: {
  messages: ChatMessage[];
  tools?: ToolDefinition[];
  toolChoice?: "auto" | "none";
}): Promise<OpenRouterChoice["message"]> {
  const { OPENROUTER_API_KEY, OPENROUTER_MODEL } = getEnv();

  const body: Record<string, unknown> = {
    model: OPENROUTER_MODEL,
    messages: params.messages,
  };

  if (params.tools?.length) {
    body.tools = params.tools;
    body.tool_choice = params.toolChoice ?? "auto";
  }

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://github.com/marcelochaves92/dionisio",
      "X-Title": "Dionisio Agent",
    },
    body: JSON.stringify(body),
  });

  const data = (await response.json()) as OpenRouterResponse;

  if (!response.ok || data.error) {
    let detail = data.error?.message ?? `OpenRouter error: HTTP ${response.status}`;
    const raw = data.error?.metadata?.raw;
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as {
          error?: { message?: string; param?: string };
        };
        if (parsed.error?.message) {
          detail = parsed.error.message;
          if (parsed.error.param) detail += ` (${parsed.error.param})`;
        }
      } catch {
        
      }
    }
    throw new Error(detail);
  }

  const choice = data.choices[0];
  if (!choice) throw new Error("OpenRouter retornou resposta vazia");

  return choice.message;
}
