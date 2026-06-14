import { dionisioFetch, DionisioApiError } from "@/lib/dionisio-client";
import type { RegisteredTool } from "./registry";

function substitutePathParams(
  path: string,
  args: Record<string, unknown>,
): string {
  return path.replace(/\{([^}]+)\}/g, (_, key: string) => {
    const value = args[key];
    if (value === undefined || value === null) {
      throw new Error(`Parâmetro de path obrigatório ausente: ${key}`);
    }
    return encodeURIComponent(String(value));
  });
}

function buildRequest(
  tool: RegisteredTool,
  args: Record<string, unknown>,
): { url: string; init: RequestInit } {
  const pathParams = new Set(
    (tool.parameters ?? [])
      .filter((p) => p.in === "path")
      .map((p) => p.name),
  );
  const queryParams = (tool.parameters ?? []).filter((p) => p.in === "query");

  const pathArgs: Record<string, unknown> = {};
  const queryArgs: Record<string, unknown> = {};
  const bodyArgs: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(args)) {
    if (key === "body") continue;
    if (pathParams.has(key)) pathArgs[key] = value;
    else if (queryParams.some((p) => p.name === key)) queryArgs[key] = value;
    else bodyArgs[key] = value;
  }

  const urlPath = substitutePathParams(tool.path, pathArgs);
  const searchParams = new URLSearchParams();

  for (const param of queryParams) {
    const value = queryArgs[param.name];
    if (value !== undefined && value !== null) {
      searchParams.set(param.name, String(value));
    }
  }

  const query = searchParams.toString();
  const url = query ? `${urlPath}?${query}` : urlPath;

  const init: RequestInit = { method: tool.method };

  const hasBody = ["POST", "PUT", "PATCH"].includes(tool.method);
  if (hasBody) {
    const payload =
      args.body !== undefined
        ? args.body
        : Object.keys(bodyArgs).length > 0
          ? bodyArgs
          : undefined;

    if (payload !== undefined) {
      init.body = JSON.stringify(payload);
    }
  }

  return { url, init };
}

export interface ToolExecutionResult {
  success: boolean;
  status: number;
  data?: unknown;
  error?: string;
}

export async function executeTool(
  tool: RegisteredTool,
  args: Record<string, unknown>,
): Promise<ToolExecutionResult> {
  try {
    const { url, init } = buildRequest(tool, args);
    const response = await dionisioFetch(url, init);
    const text = await response.text();

    let data: unknown = text;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    if (!response.ok) {
      const message =
        typeof data === "object" &&
        data !== null &&
        "message" in data &&
        typeof (data as { message: unknown }).message === "string"
          ? (data as { message: string }).message
          : `Erro HTTP ${response.status}`;

      return {
        success: false,
        status: response.status,
        data,
        error: message,
      };
    }

    return { success: true, status: response.status, data };
  } catch (error) {
    if (error instanceof DionisioApiError) {
      return {
        success: false,
        status: error.status,
        data: error.body,
        error: error.message,
      };
    }

    return {
      success: false,
      status: 500,
      error: error instanceof Error ? error.message : "Erro desconhecido",
    };
  }
}
