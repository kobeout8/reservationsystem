import {
  getAvailability,
  getUpcomingOpenDates,
  InvalidDateFormatError,
  SupabaseNotConfiguredError,
} from "@/lib/availability";
import { getTodayMyt, getWeekdayForIsoDate, isValidIsoDate } from "@/lib/date";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getBookingBaseUrl } from "@/lib/bot/prompt";
import type { BookingIntent } from "@/lib/bot/types";

export const BOT_TOOL_DECLARATIONS = [
  {
    name: "get_open_dates",
    description:
      "Read-only lookup of all upcoming open dining dates (YYYY-MM-DD and weekday) in Malaysia Time (UTC+8).",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "check_available_slots",
    description:
      "Check live time-slot availability for a specific date (YYYY-MM-DD) and party size using Seriously Bakery's open dates, Best-Fit table capacities, and MYT cutoff rules.",
    parameters: {
      type: "OBJECT",
      properties: {
        date: {
          type: "STRING",
          description: "Target dining date in YYYY-MM-DD format.",
        },
        partySize: {
          type: "INTEGER",
          description:
            "Number of guests in the party. Defaults to 2 if the customer did not specify.",
        },
      },
      required: ["date"],
    },
  },
  {
    name: "check_booking_status",
    description:
      "Look up upcoming confirmed reservations by customer email, phone number, or confirmation code (e.g. MC-XXXXXX).",
    parameters: {
      type: "OBJECT",
      properties: {
        email: {
          type: "STRING",
          description: "Customer email address used when booking.",
        },
        phone: {
          type: "STRING",
          description: "Customer phone number used when booking.",
        },
        confirmationCode: {
          type: "STRING",
          description: "Reservation confirmation code (e.g. MC-123ABC).",
        },
      },
    },
  },
  {
    name: "prepare_booking_link",
    description:
      "Generate a pre-filled booking URL for Seriously Bakery based on the customer's preferred date, time, and/or party size.",
    parameters: {
      type: "OBJECT",
      properties: {
        preferredDate: {
          type: "STRING",
          description: "Optional preferred dining date in YYYY-MM-DD format.",
        },
        preferredTime: {
          type: "STRING",
          description: "Optional preferred seating time label noted by the customer.",
        },
        partySize: {
          type: "INTEGER",
          description: "Optional party size (number of guests).",
        },
      },
    },
  },
] as const;

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  // Treat Malaysian +60 / 60 prefix equivalently to leading 0
  if (digits.startsWith("60") && digits.length >= 10) {
    return "0" + digits.slice(2);
  }
  return digits;
}

function escapeIlikePattern(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function extractTimeSlotInfo(
  rawSlot: unknown
): { label: string | null; startTime: string | null } {
  const slotObj = Array.isArray(rawSlot) ? rawSlot[0] : rawSlot;
  if (!slotObj || typeof slotObj !== "object") {
    return { label: null, startTime: null };
  }
  const record = slotObj as { label?: unknown; start_time?: unknown };
  return {
    label: typeof record.label === "string" ? record.label : null,
    startTime: typeof record.start_time === "string" ? record.start_time : null,
  };
}

async function runGetOpenDates(): Promise<Record<string, unknown>> {
  const todayMyt = getTodayMyt();
  const dates = await getUpcomingOpenDates();
  return {
    todayMyt,
    count: dates.length,
    openDates: dates.map((d) => ({
      date: d,
      weekday: getWeekdayForIsoDate(d),
    })),
  };
}

async function runCheckAvailableSlots(
  args: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const rawDate = typeof args.date === "string" ? args.date.trim() : "";
  if (!rawDate || !isValidIsoDate(rawDate)) {
    return {
      error: "Please provide a valid date in YYYY-MM-DD format.",
    };
  }

  const hasPartySize =
    args.partySize !== undefined &&
    args.partySize !== null &&
    String(args.partySize).trim() !== "";
  const parsedPartySize = hasPartySize ? Number(args.partySize) : 2;
  const partySizeDefaulted = !hasPartySize;
  const partySize =
    Number.isInteger(parsedPartySize) && parsedPartySize > 0 ? parsedPartySize : 2;

  const result = await getAvailability({
    date: rawDate,
    partySize,
    strictDate: true,
  });

  const partySizeExceedsCapacity =
    result.maxCapacity > 0 && partySize > result.maxCapacity;

  return {
    date: rawDate,
    weekday: getWeekdayForIsoDate(rawDate),
    partySize,
    partySizeDefaulted,
    maxOnlineCapacity: result.maxCapacity,
    partySizeExceedsCapacity,
    isDateOpen: result.isDateOpen,
    nearestOpenDate: result.nearestOpenDate,
    hasAnyAvailableSlot: result.slots.some((s) => s.available),
    slots: result.slots.map((s) => ({
      label: s.label,
      period: s.period,
      available: s.available,
      remaining_tables: s.remaining_tables,
    })),
  };
}

async function runCheckBookingStatus(
  args: Record<string, unknown>
): Promise<Record<string, unknown>> {
  if (!isSupabaseConfigured()) {
    throw new SupabaseNotConfiguredError();
  }

  const rawEmail = typeof args.email === "string" ? args.email.trim().toLowerCase() : "";
  const rawPhone = typeof args.phone === "string" ? args.phone.trim() : "";
  const rawCode =
    typeof args.confirmationCode === "string"
      ? args.confirmationCode.trim().toUpperCase()
      : "";

  if (!rawEmail && !rawPhone && !rawCode) {
    return {
      found: false,
      count: 0,
      error: "Please provide an email address, phone number, or confirmation code.",
    };
  }

  const normalizedPhoneInput = rawPhone ? normalizePhoneDigits(rawPhone) : "";
  if (rawPhone && normalizedPhoneInput.length < 6) {
    return {
      found: false,
      count: 0,
      error: "Please provide a valid phone number with at least 6 digits.",
    };
  }

  const todayMyt = getTodayMyt();
  const supabase = getSupabaseAdmin();

  let query = supabase
    .from("reservations")
    .select(
      "confirmation_code, reservation_date, party_size, status, guest_email, guest_phone, time_slots(label, start_time)"
    )
    .eq("status", "confirmed")
    .gte("reservation_date", todayMyt)
    .order("reservation_date", { ascending: true });

  if (rawCode) {
    query = query.eq("confirmation_code", rawCode);
  } else if (rawEmail) {
    query = query.ilike("guest_email", escapeIlikePattern(rawEmail));
  } else {
    query = query.limit(500);
  }

  const { data, error } = await query;
  if (error) {
    return { found: false, count: 0, error: error.message };
  }

  const matched = (data || []).filter((row) => {
    if (rawCode && String(row.confirmation_code || "").toUpperCase() !== rawCode) {
      return false;
    }
    if (rawEmail && String(row.guest_email || "").trim().toLowerCase() !== rawEmail) {
      return false;
    }
    if (normalizedPhoneInput) {
      const rowDigits = normalizePhoneDigits(String(row.guest_phone || ""));
      if (!rowDigits) return false;
      const matchesExact = rowDigits === normalizedPhoneInput;
      const matchesRawStrip =
        String(row.guest_phone || "").replace(/[\s\-()]/g, "") ===
        rawPhone.replace(/[\s\-()]/g, "");
      if (!matchesExact && !matchesRawStrip) {
        return false;
      }
    }
    return true;
  });

  return {
    found: matched.length > 0,
    count: matched.length,
    bookings: matched.map((row) => {
      const slotInfo = extractTimeSlotInfo(row.time_slots);
      const dateStr = String(row.reservation_date);
      return {
        status: row.status,
        date: dateStr,
        weekday: getWeekdayForIsoDate(dateStr),
        timeSlotLabel: slotInfo.label,
        startTime: slotInfo.startTime,
        partySize: row.party_size,
        confirmationCode: row.confirmation_code,
      };
    }),
  };
}

function runPrepareBookingLink(
  args: Record<string, unknown>
): Record<string, unknown> {
  const baseUrl = getBookingBaseUrl();
  const url = new URL(`${baseUrl}/`);

  const rawDate =
    typeof args.preferredDate === "string" ? args.preferredDate.trim() : "";
  const preferredDate = rawDate && isValidIsoDate(rawDate) ? rawDate : undefined;

  const rawTime =
    typeof args.preferredTime === "string" ? args.preferredTime.trim() : "";
  const preferredTime = rawTime || undefined;

  const rawParty =
    args.partySize !== undefined && args.partySize !== null
      ? Number(args.partySize)
      : NaN;
  const partySize =
    Number.isInteger(rawParty) && rawParty >= 1 && rawParty <= 50
      ? rawParty
      : undefined;

  if (preferredDate) {
    url.searchParams.set("date", preferredDate);
  }
  if (partySize !== undefined) {
    url.searchParams.set("partySize", String(partySize));
  }

  const bookingUrl = url.toString();
  const intent: BookingIntent = {
    bookingUrl,
    ...(preferredDate ? { preferredDate } : {}),
    ...(preferredTime ? { preferredTime } : {}),
    ...(partySize !== undefined ? { partySize } : {}),
  };

  return {
    bookingUrl,
    intent,
  };
}

export async function executeBotTool(
  name: string,
  args: Record<string, unknown>
): Promise<Record<string, unknown>> {
  try {
    switch (name) {
      case "get_open_dates":
        return await runGetOpenDates();
      case "check_available_slots":
        return await runCheckAvailableSlots(args);
      case "check_booking_status":
        return await runCheckBookingStatus(args);
      case "prepare_booking_link":
        return runPrepareBookingLink(args);
      default:
        return { error: `Unknown tool: ${name}` };
    }
  } catch (err) {
    if (err instanceof InvalidDateFormatError || err instanceof SupabaseNotConfiguredError) {
      return { error: err.message };
    }
    console.error(`[Bot Tool:${name}] Error:`, err);
    return {
      error: err instanceof Error ? err.message : "Tool execution failed.",
    };
  }
}
