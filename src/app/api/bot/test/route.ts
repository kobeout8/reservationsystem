import { NextRequest, NextResponse } from "next/server";
import { handleIncomingMessage } from "@/lib/bot/handler";
import type { BotChatMessage } from "@/lib/bot/types";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (process.env.ENABLE_BOT_TEST_PAGE !== "true") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not configured on this server." },
      { status: 503 }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const rawText = typeof body.text === "string" ? body.text.trim() : "";
    if (!rawText) {
      return NextResponse.json(
        { error: "Message text is required." },
        { status: 400 }
      );
    }

    if (rawText.length > 2000) {
      return NextResponse.json(
        { error: "Message text must be 2000 characters or fewer." },
        { status: 400 }
      );
    }

    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const history: BotChatMessage[] = rawHistory
      .filter(
        (item: unknown): item is { role: unknown; content: unknown } =>
          Boolean(item && typeof item === "object")
      )
      .map(
        (item: { role: unknown; content: unknown }): BotChatMessage => ({
          role: item.role === "assistant" ? "assistant" : "user",
          content: typeof item.content === "string" ? item.content : "",
        })
      )
      .filter((m: BotChatMessage) => m.content.trim().length > 0);

    const result = await handleIncomingMessage({
      text: rawText,
      history,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("[Bot Test API] Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate bot response.",
      },
      { status: 500 }
    );
  }
}
