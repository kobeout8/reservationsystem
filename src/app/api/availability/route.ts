import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getCurrentTimeMyt, getTodayMyt, isValidIsoDate } from "@/lib/date";
import type { AvailabilitySlot } from "@/lib/types";

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const requestedDate = searchParams.get("date");
    const partySizeParam = Number(searchParams.get("partySize") || "2");
    const partySize =
      Number.isInteger(partySizeParam) && partySizeParam > 0 ? partySizeParam : 2;

    if (requestedDate && !isValidIsoDate(requestedDate)) {
      return NextResponse.json(
        { error: "Invalid date format. Expected YYYY-MM-DD." },
        { status: 400 }
      );
    }

    const today = getTodayMyt();
    const currentTimeMyt = getCurrentTimeMyt();
    const supabase = getSupabaseAdmin();

    // 1. Fetch upcoming open dates (strict whitelist in MYT)
    const { data: openDateRows, error: openDatesError } = await supabase
      .from("open_dates")
      .select("date")
      .gte("date", today)
      .order("date", { ascending: true });

    if (openDatesError) {
      return NextResponse.json({ error: openDatesError.message }, { status: 500 });
    }

    const openDates = (openDateRows || []).map((r) => r.date as string);

    // 2. Fetch active tables
    const { data: tables, error: tablesError } = await supabase
      .from("restaurant_tables")
      .select("id, capacity")
      .eq("is_active", true);

    if (tablesError) {
      return NextResponse.json({ error: tablesError.message }, { status: 500 });
    }

    const activeTables = tables || [];
    const maxCapacity = activeTables.reduce((max, t) => Math.max(max, t.capacity), 0);

    // 3. Fetch active time slots
    const { data: timeSlots, error: slotsError } = await supabase
      .from("time_slots")
      .select("id, label, start_time, period, sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("start_time", { ascending: true });

    if (slotsError) {
      return NextResponse.json({ error: slotsError.message }, { status: 500 });
    }

    const targetDate =
      requestedDate && openDates.includes(requestedDate)
        ? requestedDate
        : openDates[0] || null;

    const isDateOpen = Boolean(requestedDate && openDates.includes(requestedDate));

    if (!targetDate) {
      return NextResponse.json({
        openDates,
        maxCapacity,
        isDateOpen: false,
        nearestOpenDate: null,
        slots: [],
      });
    }

    // 4. Fetch confirmed reservations for targetDate
    const { data: reservations, error: resError } = await supabase
      .from("reservations")
      .select("time_slot_id, table_id")
      .eq("reservation_date", targetDate)
      .eq("status", "confirmed");

    if (resError) {
      return NextResponse.json({ error: resError.message }, { status: 500 });
    }

    const bookedBySlot = new Map<number, Set<number>>();
    for (const r of reservations || []) {
      if (!bookedBySlot.has(r.time_slot_id)) {
        bookedBySlot.set(r.time_slot_id, new Set());
      }
      bookedBySlot.get(r.time_slot_id)!.add(r.table_id);
    }

    const eligibleTables = activeTables.filter((t) => t.capacity >= partySize);
    const isTargetToday = targetDate === today;

    const slots: AvailabilitySlot[] = (timeSlots || []).map((slot) => {
      const bookedSet = bookedBySlot.get(slot.id) || new Set<number>();
      const remaining = eligibleTables.filter((t) => !bookedSet.has(t.id)).length;
      const slotStart = String(slot.start_time || "").slice(0, 8);
      const isPastSlotToday = isTargetToday && slotStart <= currentTimeMyt;

      return {
        id: slot.id,
        label: slot.label,
        start_time: slot.start_time,
        period: slot.period,
        available: remaining > 0 && !isPastSlotToday,
        remaining_tables: isPastSlotToday ? 0 : remaining,
      };
    });

    return NextResponse.json({
      openDates,
      maxCapacity,
      isDateOpen,
      nearestOpenDate: openDates[0] || null,
      activeDate: targetDate,
      slots,
    });
  } catch (err) {
    console.error("[Availability API] Error:", err);
    return NextResponse.json(
      { error: "Failed to load availability." },
      { status: 500 }
    );
  }
}
