import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getTodayMyt } from "@/lib/date";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("restaurant_tables")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ tables: data || [] });
}

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const { name, capacity, sort_order, is_active } = body || {};
  const trimmedName = typeof name === "string" ? name.trim() : "";
  const parsedCapacity = Number(capacity);
  const parsedSort = Number(sort_order ?? 0);

  if (
    !trimmedName ||
    !Number.isInteger(parsedCapacity) ||
    parsedCapacity < 1 ||
    parsedCapacity > 50
  ) {
    return NextResponse.json(
      { error: "Table name and integer capacity (1–50) are required." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("restaurant_tables")
    .insert({
      name: trimmedName,
      capacity: parsedCapacity,
      sort_order: Number.isFinite(parsedSort) ? Math.trunc(parsedSort) : 0,
      is_active: is_active !== false,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ table: data }, { status: 201 });
}

export async function PUT(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const { id, name, capacity, sort_order, is_active } = body || {};
  const parsedId = Number(id);
  const trimmedName = typeof name === "string" ? name.trim() : "";
  const parsedCapacity = Number(capacity);
  const parsedSort = Number(sort_order ?? 0);

  if (!Number.isInteger(parsedId) || parsedId < 1) {
    return NextResponse.json({ error: "Valid table ID is required." }, { status: 400 });
  }
  if (
    !trimmedName ||
    !Number.isInteger(parsedCapacity) ||
    parsedCapacity < 1 ||
    parsedCapacity > 50
  ) {
    return NextResponse.json(
      { error: "Table name and integer capacity (1–50) are required." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("restaurant_tables")
    .update({
      name: trimmedName,
      capacity: parsedCapacity,
      sort_order: Number.isFinite(parsedSort) ? Math.trunc(parsedSort) : 0,
      is_active: Boolean(is_active),
    })
    .eq("id", parsedId)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ table: data });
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
    return NextResponse.json({ error: "Valid table ID is required." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const today = getTodayMyt();

  const { count, error: countError } = await supabase
    .from("reservations")
    .select("id", { count: "exact", head: true })
    .eq("table_id", id)
    .eq("status", "confirmed")
    .gte("reservation_date", today);

  if (countError) {
    return NextResponse.json({ error: countError.message }, { status: 500 });
  }

  if ((count || 0) > 0) {
    return NextResponse.json(
      {
        error: `Cannot delete this table because it has ${count} upcoming confirmed reservation(s). Disable it instead.`,
      },
      { status: 409 }
    );
  }

  const { error } = await supabase.from("restaurant_tables").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
