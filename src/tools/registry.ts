import type { JsonSchema, OpenApiOperation } from "./openapi-loader";
import { loadOperations } from "./openapi-loader";

export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface RegisteredTool extends OpenApiOperation {
  openAiTool: ToolDefinition;
}

export function sanitizeToolName(operationId: string): string {
  return operationId.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function parameterToProperty(param: {
  name: string;
  description?: string;
  required?: boolean;
  schema?: JsonSchema;
}): { name: string; schema: JsonSchema; required: boolean } {
  const schema: JsonSchema = {
    ...(param.schema ?? { type: "string" }),
    description: param.description ?? param.schema?.description,
  };

  return {
    name: param.name,
    schema,
    required: param.required ?? false,
  };
}

function parseSummaryFieldToken(
  token: string,
): Array<{ name: string; schema: JsonSchema; required: boolean }> {
  const trimmed = token.trim().replace(/\.$/, "");

  const bodyMatch = /^body:\s*(.+)$/i.exec(trimmed);
  if (bodyMatch) {
    const field = bodyMatch[1].trim();
    if (field === "workingHours") {
      return [
        {
          name: field,
          schema: {
            type: "object",
            description: "Horários de funcionamento por dia",
          },
          required: true,
        },
      ];
    }
    return [{ name: field, schema: { type: "string" }, required: true }];
  }

  const itemsMatch = /^items\[\{([^}]+)\}\]$/i.exec(trimmed);
  if (itemsMatch) {
    const props = itemsMatch[1].split(",").map((p) => p.trim());
    const itemProperties: Record<string, JsonSchema> = {};
    for (const p of props) {
      itemProperties[p] = { type: p === "quantity" ? "integer" : "string" };
    }
    return [
      {
        name: "items",
        schema: {
          type: "array",
          items: {
            type: "object",
            properties: itemProperties,
            required: props,
          },
        },
        required: true,
      },
    ];
  }

  if (trimmed.includes("/")) {
    return trimmed.split("/").map((part) => ({
      name: part,
      schema: { type: "integer", description: "Timestamp em milissegundos" },
      required: part === trimmed.split("/")[0],
    }));
  }

  return [{ name: trimmed, schema: { type: "string" }, required: true }];
}

function inferBodySchemaFromText(...texts: (string | undefined)[]): JsonSchema | null {
  const combined = texts.filter(Boolean).join(" ");
  const properties: Record<string, JsonSchema> = {};
  const required: string[] = [];

  const parenRegex = /\(([^)]+)\)/g;
  let match: RegExpExecArray | null;

  while ((match = parenRegex.exec(combined)) !== null) {
    const inner = match[1];
    if (/^filtro/i.test(inner.trim())) continue;

    for (const token of inner.split(",").map((t) => t.trim())) {
      for (const field of parseSummaryFieldToken(token)) {
        if (properties[field.name]) continue;
        properties[field.name] = field.schema;
        if (field.required) required.push(field.name);
      }
    }
  }

  if (Object.keys(properties).length === 0) return null;

  const schema: JsonSchema = { type: "object", properties };
  if (required.length > 0) schema.required = required;
  return schema;
}

function buildParametersSchema(operation: OpenApiOperation): JsonSchema {
  const properties: Record<string, JsonSchema> = {};
  const required: string[] = [];

  for (const param of operation.parameters ?? []) {
    if (param.in === "header" || param.in === "cookie") continue;
    const prop = parameterToProperty(param);
    properties[prop.name] = prop.schema;
    if (prop.required) required.push(prop.name);
  }

  const bodyContent = operation.requestBody?.content;
  if (bodyContent) {
    const jsonSchema =
      bodyContent["application/json"]?.schema ??
      Object.values(bodyContent)[0]?.schema;

    if (jsonSchema) {
      if (jsonSchema.type === "object" && jsonSchema.properties) {
        for (const [key, value] of Object.entries(jsonSchema.properties)) {
          properties[key] = value;
        }
        for (const key of jsonSchema.required ?? []) {
          if (!required.includes(key)) required.push(key);
        }
      } else {
        properties.body = jsonSchema;
        if (operation.requestBody?.required) required.push("body");
      }
    }
  } else if (["POST", "PUT", "PATCH"].includes(operation.method)) {
    const inferred = inferBodySchemaFromText(
      operation.summary,
      operation.description,
    );
    if (inferred?.properties) {
      for (const [key, value] of Object.entries(inferred.properties)) {
        if (!properties[key]) properties[key] = value;
      }
      for (const key of inferred.required ?? []) {
        if (!required.includes(key)) required.push(key);
      }
    }
  }

  const schema: JsonSchema = {
    type: "object",
    properties,
    additionalProperties: false,
  };

  if (required.length > 0) schema.required = required;
  return schema;
}

export function validateToolArguments(
  tool: RegisteredTool,
  args: Record<string, unknown>,
): string | null {
  const schema = tool.openAiTool.function.parameters as JsonSchema;
  const required = schema.required ?? [];

  for (const key of required) {
    const value = args[key];
    if (value === undefined || value === null || value === "") {
      return `Campo obrigatório ausente: ${key}`;
    }
  }

  const propertyCount = Object.keys(schema.properties ?? {}).length;
  if (propertyCount > 0 && required.length > 0 && Object.keys(args).length === 0) {
    return `Argumentos vazios. Campos obrigatórios: ${required.join(", ")}`;
  }

  return null;
}

function buildDescription(operation: OpenApiOperation): string {
  const parts: string[] = [];

  if (operation.summary) parts.push(operation.summary);
  if (operation.description) parts.push(operation.description);

  parts.push(`${operation.method} ${operation.path}`);

  if (operation.tags?.length) {
    parts.push(`Domínio: ${operation.tags.join(", ")}`);
  }

  if (operation.destructive) {
    parts.push(
      "⚠️ OPERAÇÃO DESTRUTIVA: irreversível. Só execute após confirmação explícita do operador.",
    );
  }

  return parts.join("\n");
}

export function operationToTool(operation: OpenApiOperation): RegisteredTool {
  const parameters = buildParametersSchema(operation) as Record<string, unknown>;
  const toolName = sanitizeToolName(operation.operationId);
  return {
    ...operation,
    openAiTool: {
      type: "function",
      function: {
        name: toolName,
        description: buildDescription(operation),
        parameters,
      },
    },
  };
}

let cachedRegistry: Map<string, RegisteredTool> | null = null;

export async function getToolRegistry(): Promise<Map<string, RegisteredTool>> {
  if (cachedRegistry) return cachedRegistry;

  const operations = await loadOperations();
  cachedRegistry = new Map(
    operations.map((op) => {
      const tool = operationToTool(op);
      return [tool.openAiTool.function.name, tool];
    }),
  );
  return cachedRegistry;
}

export async function getToolList(): Promise<RegisteredTool[]> {
  const registry = await getToolRegistry();
  return Array.from(registry.values());
}

export async function getOpenAiTools(): Promise<ToolDefinition[]> {
  const tools = await getToolList();
  return tools.map((t) => t.openAiTool);
}

export function filterToolsByDomains(
  tools: RegisteredTool[],
  domains: string[],
): RegisteredTool[] {
  if (!domains.length) return tools;
  const normalized = domains.map((d) => d.toLowerCase());
  return tools.filter((tool) =>
    tool.tags?.some((tag) => normalized.includes(tag.toLowerCase())),
  );
}

export function clearRegistryCache(): void {
  cachedRegistry = null;
}
