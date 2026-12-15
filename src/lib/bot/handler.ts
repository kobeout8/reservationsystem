import { buildSystemPrompt, HUMAN_HANDOFF_MESSAGES } from "@/lib/bot/prompt";
import { BOT_TOOL_DECLARATIONS, executeBotTool } from "@/lib/bot/tools";
import type {
  BookingIntent,
  BotChatMessage,
  BotReplyResult,
  BotToolTrace,
} from "@/lib/bot/types";

export const BOT_MODEL = "gemini-2.5-flash";
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${BOT_MODEL}:generateContent`;
const MAX_TOOL_ROUNDS = 5;
const MAX_HISTORY_MESSAGES = 20;

interface GeminiPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: {
    name?: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    name: string;
    response: Record<string, unknown>;
  };
}

interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

interface GeminiApiResponse {
  candidates?: Array<{
    content?: GeminiContent;
    finishReason?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export async function handleIncomingMessage({
  text,
  history = [],
}: {
  text: string;
  history?: BotChatMessage[];
}): Promise<BotReplyResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const trimmedText = text.trim();
  if (!trimmedText) {
    return {
      reply: HUMAN_HANDOFF_MESSAGES.en,
      toolCalls: [],
      bookingIntent: null,
      model: BOT_MODEL,
    };
  }

  const systemPrompt = buildSystemPrompt();

  const recentHistory = history
    .filter((m) => typeof m?.content === "string" && m.content.trim().length > 0)
    .slice(-MAX_HISTORY_MESSAGES)
    .map<GeminiContent>((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content.trim() }],
    }));

  const contents: GeminiContent[] = [
    ...recentHistory,
    {
      role: "user",
      parts: [{ text: trimmedText }],
    },
  ];

  const toolCalls: BotToolTrace[] = [];
  let bookingIntent: BookingIntent | null = null;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const res = await fetch(GEMINI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents,
        tools: [
          {
            functionDeclarations: BOT_TOOL_DECLARATIONS,
          },
        ],
        generationConfig: {
          temperature: 0.2,
        },
      }),
      signal: AbortSignal.timeout(25000),
    });

    const data = (await res.json().catch(() => ({}))) as GeminiApiResponse;
    if (!res.ok) {
      const errMsg = data?.error?.message || `Gemini API returned HTTP ${res.status}`;
      throw new Error(errMsg);
    }

    const candidateContent = data.candidates?.[0]?.content;
    const parts = candidateContent?.parts || [];

    const functionCalls = parts.filter((p) => p.functionCall && p.functionCall.name);

    if (functionCalls.length > 0 && candidateContent) {
      // Push model's response verbatim to preserve thought / thoughtSignature parts
      contents.push(candidateContent);

      const responseParts: GeminiPart[] = [];
      for (const part of functionCalls) {
        const fnName = String(part.functionCall?.name || "");
        const fnArgs =
          part.functionCall?.args && typeof part.functionCall.args === "object"
            ? part.functionCall.args
            : {};

        const result = await executeBotTool(fnName, fnArgs);
        toolCalls.push({
          name: fnName,
          args: fnArgs,
          result,
        });

        if (
          fnName === "prepare_booking_link" &&
          result.intent &&
          typeof result.intent === "object"
        ) {
          bookingIntent = result.intent as BookingIntent;
        }

        responseParts.push({
          functionResponse: {
            name: fnName,
            response: result,
          },
        });
      }

      contents.push({
        role: "user",
        parts: responseParts,
      });
      continue;
    }

    const replyText = parts
      .filter((p) => p.thought !== true && typeof p.text === "string")
      .map((p) => p.text!)
      .join("")
      .trim();

    return {
      reply: replyText || HUMAN_HANDOFF_MESSAGES.en,
      toolCalls,
      bookingIntent,
      model: BOT_MODEL,
    };
  }

  return {
    reply: HUMAN_HANDOFF_MESSAGES.en,
    toolCalls,
    bookingIntent,
    model: BOT_MODEL,
  };
}
