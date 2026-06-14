import { z } from "zod";

const envSchema = z.object({
  DIONISIO_API_KEY: z.string().min(1, "DIONISIO_API_KEY é obrigatória"),
  OPENROUTER_API_KEY: z.string().min(1, "OPENROUTER_API_KEY é obrigatória"),
  OPENROUTER_MODEL: z.string().default("openai/gpt-4o-mini"),
  DIONISIO_BASE_URL: z
    .string()
    .url()
    .default("https://dionisio-crm.web.app/api/case-mock"),
  DIONISIO_OPENAPI_URL: z
    .string()
    .url()
    .default("https://app.odionisio.com/api/case-mock/docs.json"),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (cachedEnv) return cachedEnv;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => i.message).join("; ");
    throw new Error(`Variáveis de ambiente inválidas: ${issues}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
