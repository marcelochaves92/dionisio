import { getEnv } from "@/lib/env";

export interface OpenApiParameter {
  name: string;
  in: "query" | "path" | "header" | "cookie";
  required?: boolean;
  description?: string;
  schema?: JsonSchema;
}

export interface JsonSchema {
  type?: string;
  format?: string;
  description?: string;
  enum?: unknown[];
  items?: JsonSchema;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean | JsonSchema;
  oneOf?: JsonSchema[];
  anyOf?: JsonSchema[];
  allOf?: JsonSchema[];
  default?: unknown;
}

export interface OpenApiOperation {
  operationId: string;
  method: string;
  path: string;
  summary?: string;
  description?: string;
  tags?: string[];
  parameters?: OpenApiParameter[];
  requestBody?: {
    required?: boolean;
    content?: Record<string, { schema?: JsonSchema }>;
  };
  destructive: boolean;
}

interface OpenApiSpec {
  paths?: Record<
    string,
    Record<
      string,
      {
        operationId?: string;
        summary?: string;
        description?: string;
        tags?: string[];
        parameters?: OpenApiParameter[];
        requestBody?: OpenApiOperation["requestBody"];
        "x-destructive"?: boolean;
      }
    >
  >;
}

let cachedSpec: OpenApiSpec | null = null;
let cachedOperations: OpenApiOperation[] | null = null;

const HTTP_METHODS = new Set([
  "get",
  "post",
  "put",
  "patch",
  "delete",
  "head",
  "options",
]);

export function normalizeOperationPath(specPath: string): string {
  const { DIONISIO_BASE_URL } = getEnv();
  const base = DIONISIO_BASE_URL.replace(/\/$/, "");

  if (base.endsWith("/api/case-mock") && specPath.startsWith("/api/case-mock")) {
    const relative = specPath.slice("/api/case-mock".length);
    return relative || "/";
  }

  if (!base.endsWith("/api/case-mock") && specPath.startsWith("/api/case-mock")) {
    return specPath;
  }

  if (!specPath.startsWith("/api/case-mock")) {
    return `/api/case-mock${specPath.startsWith("/") ? specPath : `/${specPath}`}`;
  }

  return specPath;
}

export async function loadOpenApiSpec(): Promise<OpenApiSpec> {
  if (cachedSpec) return cachedSpec;

  const { DIONISIO_OPENAPI_URL } = getEnv();
  const response = await fetch(DIONISIO_OPENAPI_URL, {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(
      `Falha ao carregar OpenAPI (${response.status}): ${DIONISIO_OPENAPI_URL}`,
    );
  }

  cachedSpec = (await response.json()) as OpenApiSpec;
  return cachedSpec;
}

function slugify(value: string): string {
  return value
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
}

function extractPathParameters(path: string): OpenApiParameter[] {
  const params: OpenApiParameter[] = [];
  const regex = /\{([^}]+)\}/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(path)) !== null) {
    params.push({
      name: match[1],
      in: "path",
      required: true,
      schema: { type: "string" },
    });
  }

  return params;
}

function mergeParameters(
  path: string,
  explicit?: OpenApiParameter[],
): OpenApiParameter[] {
  const fromPath = extractPathParameters(path);
  const declared = explicit ?? [];
  const names = new Set(declared.map((p) => p.name));
  return [...declared, ...fromPath.filter((p) => !names.has(p.name))];
}

function makeOperationId(method: string, path: string, raw?: string): string {
  if (raw) return raw;
  const cleanPath = path
    .replace(/[{}]/g, "")
    .split("/")
    .filter(Boolean)
    .join("_");
  return slugify(`${method}_${cleanPath}`);
}

export async function loadOperations(): Promise<OpenApiOperation[]> {
  if (cachedOperations) return cachedOperations;

  const spec = await loadOpenApiSpec();
  const operations: OpenApiOperation[] = [];

  for (const [specPath, pathItem] of Object.entries(spec.paths ?? {})) {
    const path = normalizeOperationPath(specPath);

    for (const [method, operation] of Object.entries(pathItem)) {
      if (!HTTP_METHODS.has(method)) continue;

      operations.push({
        operationId: makeOperationId(method, path, operation.operationId),
        method: method.toUpperCase(),
        path,
        summary: operation.summary,
        description: operation.description,
        tags: operation.tags,
        parameters: mergeParameters(path, operation.parameters),
        requestBody: operation.requestBody,
        destructive: operation["x-destructive"] === true,
      });
    }
  }

  cachedOperations = operations.sort((a, b) =>
    a.operationId.localeCompare(b.operationId),
  );
  return cachedOperations;
}

export function clearOpenApiCache(): void {
  cachedSpec = null;
  cachedOperations = null;
}
