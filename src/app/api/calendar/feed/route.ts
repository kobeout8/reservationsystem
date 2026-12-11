import { NextRequest, NextResponse } from "next/server";
import { verifyCalendarFeedToken } from "@/lib/auth";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getSiteSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parse12HourTime(timeStr: string): { hours: number; minutes: number } | null {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();

  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return { hours, minutes };
}

function parseStartAndEndTimes(
  label: string | undefined,
  startTimeFallback: string | undefined
): { startHHMMSS: string; endHHMMSS: string } {
  if (label) {
    const rangeParts = label.split(/\s*[-–—]\s*/);
    if (rangeParts.length === 2) {
      const start = parse12HourTime(rangeParts[0]);
      const end = parse12HourTime(rangeParts[1]);
      if (start && end) {
        return {
          startHHMMSS: `${pad2(start.hours)}${pad2(start.minutes)}00`,
          endHHMMSS: `${pad2(end.hours)}${pad2(end.minutes)}00`,
        };
      }
    }
  }

  // Fallback to start_time + 90 minutes
  const raw = startTimeFallback || "18:00:00";
  const [hStr, mStr] = raw.split(":");
  const startH = Number(hStr) || 18;
  const startM = Number(mStr) || 0;
  const totalEndMinutes = startH * 60 + startM + 90;
  const endH = Math.floor(totalEndMinutes / 60) % 24;
  const endM = totalEndMinutes % 60;

  return {
    startHHMMSS: `${pad2(startH)}${pad2(startM)}00`,
    endHHMMSS: `${pad2(endH)}${pad2(endM)}00`,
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

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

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
    "X-WR-TIMEZONE:Asia/Kuala_Lumpur",
    "REFRESH-INTERVAL;VALUE=DURATION:PT15M",
    "X-PUBLISHED-TTL:PT15M",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Kuala_Lumpur",
    "BEGIN:STANDARD",
    "DTSTART:19820101T000000",
    "TZOFFSETFROM:+0800",
    "TZOFFSETTO:+0800",
    "TZNAME:+08",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  for (const r of resResult.data || []) {
    const dateCompact = String(r.reservation_date).replace(/-/g, "");
    const slot = r.time_slots as { label?: string; start_time?: string; period?: string } | null;
    const table = r.restaurant_tables as { name?: string; capacity?: number } | null;

    const tableName = table?.name || `Table ${r.table_id}`;
    const slotLabel = slot?.label || slot?.start_time || "Seating";
    const { startHHMMSS, endHHMMSS } = parseStartAndEndTimes(slot?.label, slot?.start_time);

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
      `DTSTART;TZID=Asia/Kuala_Lumpur:${dateCompact}T${startHHMMSS}`,
      `DTEND;TZID=Asia/Kuala_Lumpur:${dateCompact}T${endHHMMSS}`,
      `SUMMARY:${escapeIcsText(`${r.guest_name} (${r.party_size} pax) - ${tableName}`)}`,
      `LOCATION:${escapeIcsText(`${tableName} · ${settings.restaurant_name}`)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      "STATUS:CONFIRMED",
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR", "");

  return new NextResponse(lines.join("\r\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
