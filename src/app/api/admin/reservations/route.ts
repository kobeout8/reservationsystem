import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date") || new Date().toISOString().slice(0, 10);

  const supabase = getSupabaseAdmin();

  const [resResult, tablesResult, slotsResult] = await Promise.all([
    supabase
      .from("reservations")
      .select("*, time_slots(label, period), restaurant_tables(name, capacity)")
      .eq("reservation_date", date)
      .order("created_at", { ascending: true }),
    supabase
      .from("restaurant_tables")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("time_slots")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("start_time", { ascending: true }),
  ]);

  if (resResult.error) {
    return NextResponse.json({ error: resResult.error.message }, { status: 500 });
  }

  return NextResponse.json({
    date,
    reservations: resResult.data || [],
    tables: tablesResult.data || [],
    timeSlots: slotsResult.data || [],
  });
}

export async function PATCH(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const { id, status } = body || {};
  if (!id || !["confirmed", "cancelled"].includes(status)) {
    return NextResponse.json({ error: "Invalid reservation update." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("reservations")
    .update({ status })
    .eq("id", id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ reservation: data });
}
