export interface BotChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface BotToolTrace {
  name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}

export interface BookingIntent {
  preferredDate?: string;
  preferredTime?: string;
  partySize?: number;
  bookingUrl: string;
}

export interface BotReplyResult {
  reply: string;
  toolCalls: BotToolTrace[];
  bookingIntent: BookingIntent | null;
  model: string;
}
