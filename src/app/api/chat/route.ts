import { NextRequest, NextResponse } from "next/server";
import { runAgent } from "@/agent/loop";
import type { AgentMessage } from "@/agent/types";
import type { ChatMessage } from "@/lib/openrouter";

export const runtime = "nodejs";
export const maxDuration = 120;

interface ChatRequestBody {
  message?: string;
  history?: AgentMessage[];
  internalMessages?: ChatMessage[];
  confirmDestructive?: {
    toolCallId: string;
    confirmed: boolean;
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ChatRequestBody;

    if (!body.confirmDestructive && !body.message?.trim()) {
      return NextResponse.json(
        { error: "Mensagem obrigatória." },
        { status: 400 },
      );
    }

    const result = await runAgent({
      userMessage: body.message?.trim() ?? "",
      history: body.history ?? [],
      internalMessages: body.internalMessages,
      confirmDestructive: body.confirmDestructive,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("[chat]", error);
    return NextResponse.json(
      {
        status: "error",
        error:
          error instanceof Error
            ? error.message
            : "Erro interno ao processar mensagem.",
      },
      { status: 500 },
    );
  }
}
