import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const supabase = getSupabaseAdmin();
  const today = new Date().toISOString().slice(0, 10);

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

  if (action === "toggle" && date) {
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
    const rows = dates.map((d: string) => ({ date: d }));
    const { error } = await supabase
      .from("open_dates")
      .upsert(rows, { onConflict: "date" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (action === "remove_many" && Array.isArray(dates) && dates.length > 0) {
    const { error } = await supabase.from("open_dates").delete().in("date", dates);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid open-dates action." }, { status: 400 });
}
