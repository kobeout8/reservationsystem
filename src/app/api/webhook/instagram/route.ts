import { NextRequest, NextResponse } from "next/server";
import { handleIncomingMessage } from "@/lib/bot/handler";
import { HUMAN_HANDOFF_MESSAGES } from "@/lib/bot/prompt";

export const dynamic = "force-dynamic";

interface InstagramMessagingEvent {
  sender?: { id?: string };
  recipient?: { id?: string };
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    is_deleted?: boolean;
    is_unsupported?: boolean;
    attachments?: Array<{ type?: string }>;
  };
}

interface InstagramWebhookBody {
  object?: string;
  entry?: Array<{
    id?: string;
    messaging?: InstagramMessagingEvent[];
  }>;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string
): Promise<boolean> {
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }

  const providedHex = signatureHeader.slice("sha256=".length).toLowerCase();
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(appSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, enc.encode(rawBody));
  const expectedHex = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return constantTimeEqual(providedHex, expectedHex);
}

async function sendInstagramDmReply(recipientId: string, text: string): Promise<void> {
  const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    console.warn(
      "[Instagram Webhook] INSTAGRAM_ACCESS_TOKEN is not configured; skipping DM send."
    );
    return;
  }

  const res = await fetch("https://graph.instagram.com/v21.0/me/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      recipient: { id: recipientId },
      message: { text },
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error(
      `[Instagram Webhook] Graph API error (${res.status}):`,
      errText
    );
  }
}

export async function GET(request: NextRequest) {
  const verifyToken = process.env.INSTAGRAM_VERIFY_TOKEN?.trim();
  if (!verifyToken) {
    return NextResponse.json(
      { error: "INSTAGRAM_VERIFY_TOKEN is not configured." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token") || "";
  const challenge = searchParams.get("hub.challenge") || "";

  if (mode === "subscribe" && constantTimeEqual(token, verifyToken)) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const appSecret = process.env.INSTAGRAM_APP_SECRET?.trim();

  if (appSecret) {
    const sigHeader = request.headers.get("x-hub-signature-256");
    const valid = await verifyMetaSignature(rawBody, sigHeader, appSecret);
    if (!valid) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  }

  let body: InstagramWebhookBody | null = null;
  try {
    body = JSON.parse(rawBody) as InstagramWebhookBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const entries = Array.isArray(body?.entry) ? body.entry : [];

  for (const entry of entries) {
    const events = Array.isArray(entry?.messaging) ? entry.messaging : [];
    for (const event of events) {
      const senderId = event?.sender?.id;
      const msg = event?.message;

      if (!senderId || !msg) continue;
      if (msg.is_echo === true || msg.is_deleted === true) continue;

      const hasAttachments =
        Array.isArray(msg.attachments) && msg.attachments.length > 0;
      const incomingText = typeof msg.text === "string" ? msg.text.trim() : "";

      let replyText: string;

      if (hasAttachments || msg.is_unsupported || !incomingText) {
        replyText = HUMAN_HANDOFF_MESSAGES.en;
      } else {
        try {
          const result = await handleIncomingMessage({ text: incomingText });
          replyText = result.reply;
        } catch (err) {
          console.error("[Instagram Webhook] Bot handler error:", err);
          replyText = HUMAN_HANDOFF_MESSAGES.en;
        }
      }

      await sendInstagramDmReply(senderId, replyText);
    }
  }

  return NextResponse.json({ received: true }, { status: 200 });
}
