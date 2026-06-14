import { getEnv } from "./env";

export class DionisioApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: unknown,
  ) {
    super(message);
    this.name = "DionisioApiError";
  }
}

export async function dionisioFetch(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const { DIONISIO_BASE_URL, DIONISIO_API_KEY } = getEnv();
  const url = path.startsWith("http")
    ? path
    : `${DIONISIO_BASE_URL.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;

  return fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${DIONISIO_API_KEY}`,
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
}

export async function dionisioJson<T = unknown>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await dionisioFetch(path, init);
  const text = await response.text();
  let body: unknown = text;

  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!response.ok) {
    const message =
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof (body as { message: unknown }).message === "string"
        ? (body as { message: string }).message
        : `Erro HTTP ${response.status}`;

    throw new DionisioApiError(message, response.status, body);
  }

  return body as T;
}
