"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  MessageSquare,
  RotateCcw,
  Send,
  Wrench,
} from "lucide-react";
import type { BookingIntent, BotChatMessage, BotToolTrace } from "@/lib/bot/types";
import { BotanicalCrest, CornerFiligree } from "@/components/BotanicalFlourish";

interface SimulatorTurn extends BotChatMessage {
  id: string;
  toolCalls?: BotToolTrace[];
  bookingIntent?: BookingIntent | null;
  model?: string;
}

const SAMPLE_PROMPTS = [
  "Which days are you open this month?",
  "Any tables for 3 people this Saturday?",
  "你们有主食吗？walk-in可以吗？",
  "Boleh check booking saya? Code MC-XXXXXX",
  "Can I cancel my booking for tomorrow?",
];

const URL_SPLIT_RE = /(https?:\/\/[^\s<>()]+[^\s<>().,!?;:'")\]])/g;
const URL_EXACT_RE = /^https?:\/\/[^\s<>()]+$/;

function renderMessageWithLinks(text: string) {
  const parts = text.split(URL_SPLIT_RE);
  return parts.map((part, idx) => {
    if (URL_EXACT_RE.test(part)) {
      return (
        <a
          key={`${idx}-${part}`}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold underline decoration-[#C8B18E] underline-offset-2 hover:opacity-80"
        >
          <span>{part}</span>
          <ExternalLink className="inline h-3 w-3 shrink-0" />
        </a>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

let turnCounter = 0;
function createTurnId(prefix: "u" | "a"): string {
  turnCounter += 1;
  return `${prefix}-${turnCounter}`;
}

export function BotTestChat() {
  const [messages, setMessages] = useState<SimulatorTurn[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [debugOpen, setDebugOpen] = useState(true);
  const [lastDebug, setLastDebug] = useState<{
    toolCalls: BotToolTrace[];
    bookingIntent: BookingIntent | null;
    model?: string;
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function sendMessage(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    setErrorMsg(null);
    const userTurn: SimulatorTurn = {
      id: createTurnId("u"),
      role: "user",
      content: trimmed,
    };

    const historyPayload: BotChatMessage[] = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userTurn]);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/bot/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          history: historyPayload,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrorMsg(data.error || "Failed to get response from Seriously Bakery bot.");
        setSending(false);
        return;
      }

      const assistantTurn: SimulatorTurn = {
        id: createTurnId("a"),
        role: "assistant",
        content: String(data.reply || ""),
        toolCalls: Array.isArray(data.toolCalls) ? data.toolCalls : [],
        bookingIntent: data.bookingIntent ?? null,
        model: data.model,
      };

      setMessages((prev) => [...prev, assistantTurn]);
      setLastDebug({
        toolCalls: assistantTurn.toolCalls || [],
        bookingIntent: assistantTurn.bookingIntent ?? null,
        model: assistantTurn.model,
      });
    } catch {
      setErrorMsg("Unable to connect to /api/bot/test.");
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  function handleReset() {
    setMessages([]);
    setLastDebug(null);
    setErrorMsg(null);
    setInput("");
  }

  return (
    <main className="min-h-screen px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#C8B18E] bg-[#FAF6F0]/90 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#6E6256] transition hover:border-[#556B57] hover:text-[#556B57]"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Booking Page</span>
          </Link>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#C8B18E] bg-[#FAF6F0]/90 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#6E6256] transition hover:border-[#B88B84] hover:text-[#7A3530]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Chat</span>
          </button>
        </div>

        <div className="stationery-outer sepia-shadow">
          <div className="stationery-inner px-5 py-7 sm:px-9 sm:py-9">
            <CornerFiligree />

            <header className="text-center">
              <BotanicalCrest className="mb-2" />
              <p className="text-[10px] font-bold uppercase tracking-[0.26em] text-[#556B57]">
                Local Instagram DM Simulator
              </p>
              <h1 className="font-serif-display mt-1 text-3xl font-medium text-[#2E2620] sm:text-4xl">
                Seriously Bakery · AI Concierge
              </h1>
              <p className="mt-1 text-xs text-[#6E6256]">
                Read-only Gemini 2.5 Flash test bench connected to live Supabase availability.
              </p>
            </header>

            {/* Quick Sample Prompts */}
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {SAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendMessage(prompt)}
                  className="rounded-full border border-[#C8B18E] bg-[#F5EDE0] px-3 py-1 text-xs text-[#2E2620] transition hover:border-[#556B57] hover:bg-[#FAF1EC] disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-5">
              {/* Chat Transcript & Input */}
              <div className="flex flex-col border border-[#C8B18E] bg-[#FAF6F0] lg:col-span-3">
                <div className="flex items-center justify-between border-b border-[#DDD2BF] bg-[#F5EDE0] px-4 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#556B57]">
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>DM Conversation</span>
                  </div>
                  <span className="text-[11px] text-[#6E6256]">
                    {messages.length} {messages.length === 1 ? "message" : "messages"}
                  </span>
                </div>

                <div className="h-[400px] space-y-3 overflow-y-auto p-4">
                  {messages.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-center">
                      <p className="font-serif-display max-w-xs text-base italic text-[#6E6256]">
                        Send a customer DM in English, Chinese, or Malay to test tool calling and booking links.
                      </p>
                    </div>
                  ) : (
                    messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-lg px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                            m.role === "user"
                              ? "border border-[#556B57] bg-[#556B57] text-[#FFFDF8]"
                              : "border border-[#C8B18E] bg-[#FFFDF8] text-[#2E2620]"
                          }`}
                        >
                          {m.role === "assistant"
                            ? renderMessageWithLinks(m.content)
                            : m.content}
                        </div>
                      </div>
                    ))
                  )}

                  {sending && (
                    <div className="flex justify-start">
                      <div className="rounded-lg border border-[#C8B18E] bg-[#FFFDF8] px-4 py-2 text-xs italic text-[#6E6256]">
                        Seriously Bakery is typing...
                      </div>
                    </div>
                  )}
                  <div ref={bottomRef} />
                </div>

                {errorMsg && (
                  <div className="border-t border-[#C48B84] bg-[#FAF1EC] px-4 py-2 text-xs text-[#7A3530]">
                    {errorMsg}
                  </div>
                )}

                <form
                  onSubmit={handleFormSubmit}
                  className="flex gap-2 border-t border-[#DDD2BF] bg-[#F5EDE0] p-3"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Type a simulated Instagram DM..."
                    disabled={sending}
                    className="flex-1 rounded-sm border border-[#C8B18E] bg-[#FFFDF8] px-3.5 py-2 text-sm text-[#2E2620] placeholder:text-[#6E6256]/55 focus:border-[#556B57] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    className="inline-flex items-center gap-1.5 border border-[#556B57] bg-[#556B57] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#FFFDF8] transition hover:bg-[#435745] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Send</span>
                  </button>
                </form>
              </div>

              {/* Collapsible Debug Panel */}
              <div className="border border-[#C8B18E] bg-[#FAF6F0] lg:col-span-2">
                <button
                  type="button"
                  onClick={() => setDebugOpen((o) => !o)}
                  className="flex w-full items-center justify-between border-b border-[#DDD2BF] bg-[#F5EDE0] px-4 py-2.5 text-left"
                >
                  <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#556B57]">
                    <Wrench className="h-3.5 w-3.5" />
                    <span>Tool &amp; Intent Inspector</span>
                  </span>
                  {debugOpen ? (
                    <ChevronDown className="h-4 w-4 text-[#6E6256]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-[#6E6256]" />
                  )}
                </button>

                {debugOpen && (
                  <div className="max-h-[465px] space-y-4 overflow-y-auto p-4 text-xs">
                    {!lastDebug ? (
                      <p className="italic text-[#6E6256]">
                        Send a message to inspect triggered tools, detected booking intent, and raw tool outputs.
                      </p>
                    ) : (
                      <>
                        <div>
                          <p className="mb-1.5 font-bold uppercase tracking-wider text-[#6E6256]">
                            Triggered Tools ({lastDebug.toolCalls.length})
                          </p>
                          {lastDebug.toolCalls.length === 0 ? (
                            <p className="italic text-[#6E6256]">None (answered from knowledge base)</p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {lastDebug.toolCalls.map((tc, i) => (
                                <span
                                  key={`${tc.name}-${i}`}
                                  className="rounded-sm border border-[#556B57]/40 bg-[#556B57]/10 px-2 py-0.5 font-mono text-[11px] text-[#556B57]"
                                >
                                  {tc.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div>
                          <p className="mb-1.5 font-bold uppercase tracking-wider text-[#6E6256]">
                            Detected Pre-Booking Intent
                          </p>
                          {lastDebug.bookingIntent ? (
                            <div className="space-y-1 border border-[#DDD2BF] bg-[#FFFDF8] p-2.5">
                              <div>
                                <span className="text-[#6E6256]">Date: </span>
                                <strong>{lastDebug.bookingIntent.preferredDate || "—"}</strong>
                              </div>
                              <div>
                                <span className="text-[#6E6256]">Time: </span>
                                <strong>{lastDebug.bookingIntent.preferredTime || "—"}</strong>
                              </div>
                              <div>
                                <span className="text-[#6E6256]">Party Size: </span>
                                <strong>{lastDebug.bookingIntent.partySize ?? "—"}</strong>
                              </div>
                              <div className="pt-1">
                                <a
                                  href={lastDebug.bookingIntent.bookingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-bold text-[#556B57] underline"
                                >
                                  Open Pre-filled Link
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                            </div>
                          ) : (
                            <p className="italic text-[#6E6256]">No booking link prepared yet.</p>
                          )}
                        </div>

                        <div>
                          <p className="mb-1.5 font-bold uppercase tracking-wider text-[#6E6256]">
                            Raw JSON Tool Results
                          </p>
                          <pre className="max-h-60 overflow-auto border border-[#DDD2BF] bg-[#FFFDF8] p-2.5 font-mono text-[11px] leading-relaxed text-[#2E2620]">
                            {JSON.stringify(lastDebug.toolCalls, null, 2)}
                          </pre>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
