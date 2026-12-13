import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getTodayMyt } from "@/lib/date";

const TIME_FORMAT_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("time_slots")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("start_time", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ timeSlots: data || [] });
}

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const { label, start_time, period, sort_order, is_active } = body || {};
  const trimmedLabel = typeof label === "string" ? label.trim() : "";
  const trimmedStart = typeof start_time === "string" ? start_time.trim() : "";
  const parsedSort = Number(sort_order ?? 0);

  if (!trimmedLabel || !TIME_FORMAT_RE.test(trimmedStart)) {
    return NextResponse.json(
      { error: "Valid time slot label and start time (HH:MM) are required." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("time_slots")
    .insert({
      label: trimmedLabel,
      start_time: trimmedStart,
      period: String(period || "Dinner").trim() || "Dinner",
      sort_order: Number.isFinite(parsedSort) ? Math.trunc(parsedSort) : 0,
      is_active: is_active !== false,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ timeSlot: data }, { status: 201 });
}

export async function PUT(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const { id, label, start_time, period, sort_order, is_active } = body || {};
  const parsedId = Number(id);
  const trimmedLabel = typeof label === "string" ? label.trim() : "";
  const trimmedStart = typeof start_time === "string" ? start_time.trim() : "";
  const parsedSort = Number(sort_order ?? 0);

  if (!Number.isInteger(parsedId) || parsedId < 1) {
    return NextResponse.json({ error: "Valid time slot ID is required." }, { status: 400 });
  }
  if (!trimmedLabel || !TIME_FORMAT_RE.test(trimmedStart)) {
    return NextResponse.json(
      { error: "Valid time slot label and start time (HH:MM) are required." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("time_slots")
    .update({
      label: trimmedLabel,
      start_time: trimmedStart,
      period: String(period || "Dinner").trim() || "Dinner",
      sort_order: Number.isFinite(parsedSort) ? Math.trunc(parsedSort) : 0,
      is_active: Boolean(is_active),
    })
    .eq("id", parsedId)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ timeSlot: data });
}

export async function DELETE(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1) {
    return NextResponse.json({ error: "Valid time slot ID is required." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const today = getTodayMyt();

  const { count, error: countError } = await supabase
    .from("reservations")
    .select("id", { count: "exact", head: true })
    .eq("time_slot_id", id)
    .eq("status", "confirmed")
    .gte("reservation_date", today);

  if (countError) {
    return NextResponse.json({ error: countError.message }, { status: 500 });
  }

  if ((count || 0) > 0) {
    return NextResponse.json(
      {
        error: `Cannot delete this time slot because it has ${count} upcoming confirmed reservation(s). Disable it instead.`,
      },
      { status: 409 }
    );
  }

  const { error } = await supabase.from("time_slots").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
