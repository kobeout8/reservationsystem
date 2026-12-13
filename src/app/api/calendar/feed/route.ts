import { NextRequest, NextResponse } from "next/server";
import { verifyCalendarFeedToken } from "@/lib/auth";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getSiteSettings } from "@/lib/settings";
import { addDaysIso, getOffsetDateMyt, RESTAURANT_TIMEZONE } from "@/lib/date";

export const dynamic = "force-dynamic";

function escapeIcsText(value: string): string {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/**
 * RFC 5545 Section 3.1: Lines of text SHOULD NOT be longer than 75 octets,
 * excluding the line break. Folded lines use CRLF followed by a single SPACE.
 */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) {
    return line;
  }

  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;
  let maxBytes = 75;

  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    if (currentBytes + charBytes > maxBytes) {
      chunks.push(current);
      current = " " + char;
      currentBytes = 1 + charBytes;
      maxBytes = 75;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks.join("\r\n");
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseTimeToken(
  timeStr: string,
  inheritedMeridiem?: string
): { hours: number; minutes: number; meridiem?: string } | null {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const explicitMeridiem = match[3]?.toUpperCase();
  const meridiem = explicitMeridiem || inheritedMeridiem;

  if (minutes < 0 || minutes > 59) return null;

  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === "PM" && hours < 12) hours += 12;
    if (meridiem === "AM" && hours === 12) hours = 0;
  } else {
    if (hours < 0 || hours > 23) return null;
  }

  return { hours, minutes, meridiem: explicitMeridiem };
}

function parseStartAndEndTimes(
  label: string | undefined,
  startTimeFallback: string | undefined
): { startHHMMSS: string; endHHMMSS: string; crossesMidnight: boolean } {
  if (label) {
    const rangeParts = label.split(/\s*[-–—]\s*/);
    if (rangeParts.length === 2) {
      const endParsed = parseTimeToken(rangeParts[1]);
      const startParsed = parseTimeToken(rangeParts[0], endParsed?.meridiem);
      if (startParsed && endParsed) {
        const startMins = startParsed.hours * 60 + startParsed.minutes;
        const endMins = endParsed.hours * 60 + endParsed.minutes;
        const crossesMidnight = endMins <= startMins;
        return {
          startHHMMSS: `${pad2(startParsed.hours)}${pad2(startParsed.minutes)}00`,
          endHHMMSS: `${pad2(endParsed.hours)}${pad2(endParsed.minutes)}00`,
          crossesMidnight,
        };
      }
    }
  }

  // Fallback to start_time + 90 minutes (handling 00:xx midnight cleanly)
  const raw = startTimeFallback || "18:00:00";
  const [hStr, mStr] = raw.split(":");
  const parsedH = Number(hStr);
  const parsedM = Number(mStr);
  const startH = Number.isInteger(parsedH) && parsedH >= 0 && parsedH <= 23 ? parsedH : 18;
  const startM = Number.isInteger(parsedM) && parsedM >= 0 && parsedM <= 59 ? parsedM : 0;

  const startTotal = startH * 60 + startM;
  const endTotal = startTotal + 90;
  const crossesMidnight = endTotal >= 24 * 60;
  const endH = Math.floor(endTotal / 60) % 24;
  const endM = endTotal % 60;

  return {
    startHHMMSS: `${pad2(startH)}${pad2(startM)}00`,
    endHHMMSS: `${pad2(endH)}${pad2(endM)}00`,
    crossesMidnight,
  };
}

function formatUtcTimestamp(date: Date): string {
  return (
    date.getUTCFullYear() +
    pad2(date.getUTCMonth() + 1) +
    pad2(date.getUTCDate()) +
    "T" +
    pad2(date.getUTCHours()) +
    pad2(date.getUTCMinutes()) +
    pad2(date.getUTCSeconds()) +
    "Z"
  );
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token");

  if (!(await verifyCalendarFeedToken(token))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const thirtyDaysAgo = getOffsetDateMyt(-30);

  const supabase = getSupabaseAdmin();
  const [settings, resResult] = await Promise.all([
    getSiteSettings(),
    supabase
      .from("reservations")
      .select("*, time_slots(label, start_time, period), restaurant_tables(name, capacity)")
      .eq("status", "confirmed")
      .gte("reservation_date", thirtyDaysAgo)
      .order("reservation_date", { ascending: true }),
  ]);

  if (resResult.error) {
    return NextResponse.json({ error: resResult.error.message }, { status: 500 });
  }

  const dtStamp = formatUtcTimestamp(new Date());
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ReservationSystem//Maison Celadon//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(settings.restaurant_name)} Reservations`,
    `X-WR-TIMEZONE:${RESTAURANT_TIMEZONE}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT15M",
    "X-PUBLISHED-TTL:PT15M",
    "BEGIN:VTIMEZONE",
    `TZID:${RESTAURANT_TIMEZONE}`,
    "BEGIN:STANDARD",
    "DTSTART:19820101T000000",
    "TZOFFSETFROM:+0800",
    "TZOFFSETTO:+0800",
    "TZNAME:+08",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  for (const r of resResult.data || []) {
    const startDateIso = String(r.reservation_date);
    const slot = r.time_slots as { label?: string; start_time?: string; period?: string } | null;
    const table = r.restaurant_tables as { name?: string; capacity?: number } | null;

    const tableName = table?.name || `Table ${r.table_id}`;
    const slotLabel = slot?.label || slot?.start_time || "Seating";
    const { startHHMMSS, endHHMMSS, crossesMidnight } = parseStartAndEndTimes(
      slot?.label,
      slot?.start_time
    );

    const startDateCompact = startDateIso.replace(/-/g, "");
    const endDateCompact = (
      crossesMidnight ? addDaysIso(startDateIso, 1) : startDateIso
    ).replace(/-/g, "");

    const description = [
      `Confirmation Code: ${r.confirmation_code}`,
      `Guest Name: ${r.guest_name}`,
      `Party Size: ${r.party_size} pax`,
      `Table: ${tableName}`,
      `Seating Time: ${slotLabel}`,
      `Phone: ${r.guest_phone}`,
      `Email: ${r.guest_email}`,
    ].join("\n");

    lines.push(
      "BEGIN:VEVENT",
      `UID:reservation-${r.id}@reservationsystem`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=${RESTAURANT_TIMEZONE}:${startDateCompact}T${startHHMMSS}`,
      `DTEND;TZID=${RESTAURANT_TIMEZONE}:${endDateCompact}T${endHHMMSS}`,
      `SUMMARY:${escapeIcsText(`${r.guest_name} (${r.party_size} pax) - ${tableName}`)}`,
      `LOCATION:${escapeIcsText(`${tableName} · ${settings.restaurant_name}`)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      "STATUS:CONFIRMED",
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");

  const body = lines.map(foldIcsLine).join("\r\n") + "\r\n";

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
