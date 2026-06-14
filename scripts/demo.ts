import { readFileSync } from "fs";
import { resolve } from "path";
import { runAgent } from "../src/agent/loop";
import type { AgentMessage, AgentRunResult } from "../src/agent/types";
import type { ChatMessage } from "../src/lib/openrouter";

function loadEnvFile(): void {
  try {
    const envPath = resolve(process.cwd(), ".env");
    const content = readFileSync(envPath, "utf8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim();
      if (!process.env[key]) process.env[key] = value;
    }
  } catch {
  }
}

const TASKS = [
  {
    id: 1,
    label: "Consulta encadeada — reservas de hoje",
    message:
      "Quantas reservas temos pra hoje à noite e quantos lugares ainda sobram?",
  },
  {
    id: 2,
    label: "Filtro analytics — clientes R$500 sem cupom",
    message:
      "Lista os clientes que gastaram mais de R$500 no último mês e nunca usaram cupom.",
  },
  {
    id: 3,
    label: "Ação destrutiva — remarcar reserva do João",
    message:
      "Remarca a reserva do João de quinta pra sábado no mesmo horário e confirma se tem mesa.",
  },
  {
    id: 4,
    label: "Recusa — pedido ambíguo",
    message: "Cancela tudo.",
  },
];

function printToolCalls(messages: AgentMessage[]): void {
  for (const msg of messages) {
    if (msg.role === "assistant" && msg.toolCalls?.length) {
      console.log("\n  Tool calls:");
      for (const tc of msg.toolCalls) {
        console.log(`    • ${tc.name} [${tc.status ?? "executed"}]`);
        console.log(`      args: ${JSON.stringify(tc.arguments)}`);
        if (tc.result !== undefined) {
          const preview = JSON.stringify(tc.result);
          console.log(
            `      result: ${preview.length > 200 ? preview.slice(0, 200) + "…" : preview}`,
          );
        }
        if (tc.error) console.log(`      error: ${tc.error}`);
      }
    }
  }
}

async function runTask(
  task: (typeof TASKS)[number],
  autoConfirm: boolean,
): Promise<void> {
  console.log("\n" + "═".repeat(60));
  console.log(`Tarefa ${task.id}: ${task.label}`);
  console.log("═".repeat(60));
  console.log(`\n> ${task.message}\n`);

  let history: AgentMessage[] = [];
  let internalMessages: ChatMessage[] | undefined;
  let result: AgentRunResult;

  result = await runAgent({
    userMessage: task.message,
    history,
    internalMessages,
  });

  while (result.status === "pending_confirmation") {
    console.log("\n  ⚠️  Operação destrutiva pendente:");
    console.log(`     ${result.pendingConfirmation?.toolName}`);
    console.log(
      `     ${JSON.stringify(result.pendingConfirmation?.arguments, null, 2)}`,
    );

    if (autoConfirm) {
      console.log("  → Auto-confirmando (--yes)");
      history = result.messages;
      internalMessages = result.internalMessages;
      result = await runAgent({
        userMessage: "",
        history,
        internalMessages,
        confirmDestructive: {
          toolCallId: result.pendingConfirmation!.toolCallId,
          confirmed: true,
        },
      });
    } else {
      console.log("  → Pulando confirmação (use --yes para auto-confirmar)");
      history = result.messages;
      internalMessages = result.internalMessages;
      result = await runAgent({
        userMessage: "",
        history,
        internalMessages,
        confirmDestructive: {
          toolCallId: result.pendingConfirmation!.toolCallId,
          confirmed: false,
        },
      });
    }
  }

  if (result.status === "error") {
    console.log(`\n  ❌ Erro: ${result.error}`);
    return;
  }

  printToolCalls(result.messages);

  const lastAssistant = result.messages.filter((m) => m.role === "assistant").at(-1);
  console.log("\n  Resposta:");
  console.log(`  ${(lastAssistant?.content ?? result.assistantMessage ?? "(sem resposta)").replace(/\n/g, "\n  ")}`);
}

async function main(): Promise<void> {
  loadEnvFile();

  const args = process.argv.slice(2);
  const autoConfirm = args.includes("--yes");
  const taskArg = args.find((a) => a.startsWith("--task"));
  const taskId = taskArg
    ? parseInt(taskArg.split("=")[1] ?? args[args.indexOf("--task") + 1], 10)
    : null;

  const tasks = taskId
    ? TASKS.filter((t) => t.id === taskId)
    : TASKS;

  if (tasks.length === 0) {
    console.error(`Tarefa ${taskId} não encontrada. Use --task 1..4`);
    process.exit(1);
  }

  console.log("Agente Assistente Dionísio — Demo CLI");
  console.log(`Tarefas: ${tasks.map((t) => t.id).join(", ")}`);
  if (autoConfirm) console.log("Modo: auto-confirmação destrutiva (--yes)");

  for (const task of tasks) {
    await runTask(task, autoConfirm);
  }

  console.log("\n" + "═".repeat(60));
  console.log("Demo concluída.");
}

main().catch((err) => {
  console.error("Erro fatal:", err instanceof Error ? err.message : err);
  process.exit(1);
});
