import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getTodayMyt, isValidIsoDate } from "@/lib/date";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const supabase = getSupabaseAdmin();
  const today = getTodayMyt();

  const [openRes, countsRes] = await Promise.all([
    supabase.from("open_dates").select("date").gte("date", today).order("date"),
    supabase
      .from("reservations")
      .select("reservation_date")
      .gte("reservation_date", today)
      .eq("status", "confirmed"),
  ]);

  if (openRes.error) {
    return NextResponse.json({ error: openRes.error.message }, { status: 500 });
  }

  const bookingCounts: Record<string, number> = {};
  for (const row of countsRes.data || []) {
    const d = row.reservation_date as string;
    bookingCounts[d] = (bookingCounts[d] || 0) + 1;
  }

  return NextResponse.json({
    openDates: (openRes.data || []).map((r) => r.date as string),
    bookingCounts,
  });
}

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const { action, date, dates } = body || {};
  const supabase = getSupabaseAdmin();
  const today = getTodayMyt();

  if (action === "toggle" && typeof date === "string") {
    if (!isValidIsoDate(date)) {
      return NextResponse.json({ error: "Invalid date format." }, { status: 400 });
    }
    if (date < today) {
      return NextResponse.json({ error: "Cannot modify a past date." }, { status: 400 });
    }

    const { data: existing } = await supabase
      .from("open_dates")
      .select("date")
      .eq("date", date)
      .maybeSingle();

    if (existing) {
      const { error } = await supabase.from("open_dates").delete().eq("date", date);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ open: false, date });
    } else {
      const { error } = await supabase.from("open_dates").insert({ date });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ open: true, date });
    }
  }

  if (action === "add_many" && Array.isArray(dates) && dates.length > 0) {
    const validDates = dates
      .map((d) => String(d).trim())
      .filter((d) => isValidIsoDate(d) && d >= today);
    if (validDates.length === 0) {
      return NextResponse.json({ error: "No valid upcoming dates provided." }, { status: 400 });
    }
    const rows = validDates.map((d) => ({ date: d }));
    const { error } = await supabase
      .from("open_dates")
      .upsert(rows, { onConflict: "date" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (action === "remove_many" && Array.isArray(dates) && dates.length > 0) {
    const validDates = dates
      .map((d) => String(d).trim())
      .filter((d) => isValidIsoDate(d) && d >= today);
    if (validDates.length === 0) {
      return NextResponse.json({ error: "No valid upcoming dates provided." }, { status: 400 });
    }
    const { error } = await supabase.from("open_dates").delete().in("date", validDates);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid open-dates action." }, { status: 400 });
}
