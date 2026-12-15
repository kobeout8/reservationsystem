import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getCurrentTimeMyt, getTodayMyt, isValidIsoDate } from "@/lib/date";
import type { AvailabilitySlot } from "@/lib/types";

export class InvalidDateFormatError extends Error {
  constructor(message = "Invalid date format. Expected YYYY-MM-DD.") {
    super(message);
    this.name = "InvalidDateFormatError";
  }
}

export class SupabaseNotConfiguredError extends Error {
  constructor(message = "Database is not configured.") {
    super(message);
    this.name = "SupabaseNotConfiguredError";
  }
}

export interface AvailabilityResult {
  openDates: string[];
  maxCapacity: number;
  isDateOpen: boolean;
  nearestOpenDate: string | null;
  activeDate: string | null;
  slots: AvailabilitySlot[];
  requestedDate: string | null;
  partySize: number;
  todayMyt: string;
}

export async function getUpcomingOpenDates(): Promise<string[]> {
  if (!isSupabaseConfigured()) {
    throw new SupabaseNotConfiguredError();
  }

  const todayMyt = getTodayMyt();
  const supabase = getSupabaseAdmin();
  const { data: openDateRows, error: openDatesError } = await supabase
    .from("open_dates")
    .select("date")
    .gte("date", todayMyt)
    .order("date", { ascending: true });

  if (openDatesError) {
    throw new Error(openDatesError.message);
  }

  return (openDateRows || []).map((r) => r.date as string);
}

export async function getAvailability(options?: {
  date?: string | null;
  partySize?: number;
  strictDate?: boolean;
}): Promise<AvailabilityResult> {
  if (!isSupabaseConfigured()) {
    throw new SupabaseNotConfiguredError();
  }

  const requestedDate = options?.date ? options.date.trim() : null;
  if (requestedDate && !isValidIsoDate(requestedDate)) {
    throw new InvalidDateFormatError("Invalid date format. Expected YYYY-MM-DD.");
  }

  const rawPartySize = Number(options?.partySize ?? 2);
  const partySize =
    Number.isInteger(rawPartySize) && rawPartySize > 0 ? rawPartySize : 2;

  const todayMyt = getTodayMyt();
  const currentTimeMyt = getCurrentTimeMyt();
  const supabase = getSupabaseAdmin();

  const [openDatesResult, tablesResult, slotsResult] = await Promise.all([
    supabase
      .from("open_dates")
      .select("date")
      .gte("date", todayMyt)
      .order("date", { ascending: true }),
    supabase
      .from("restaurant_tables")
      .select("id, capacity")
      .eq("is_active", true),
    supabase
      .from("time_slots")
      .select("id, label, start_time, period, sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("start_time", { ascending: true }),
  ]);

  if (openDatesResult.error) {
    throw new Error(openDatesResult.error.message);
  }
  if (tablesResult.error) {
    throw new Error(tablesResult.error.message);
  }
  if (slotsResult.error) {
    throw new Error(slotsResult.error.message);
  }

  const openDates = (openDatesResult.data || []).map((r) => r.date as string);
  const activeTables = tablesResult.data || [];
  const maxCapacity = activeTables.reduce((max, t) => Math.max(max, t.capacity), 0);
  const timeSlots = slotsResult.data || [];

  const isDateOpen = Boolean(requestedDate && openDates.includes(requestedDate));
  const nearestOpenDate = openDates[0] || null;
  const targetDate = options?.strictDate
    ? isDateOpen
      ? requestedDate!
      : null
    : isDateOpen
    ? requestedDate!
    : nearestOpenDate;

  if (!targetDate) {
    return {
      openDates,
      maxCapacity,
      isDateOpen: false,
      nearestOpenDate,
      activeDate: null,
      slots: [],
      requestedDate,
      partySize,
      todayMyt,
    };
  }

  const { data: reservations, error: resError } = await supabase
    .from("reservations")
    .select("time_slot_id, table_id")
    .eq("reservation_date", targetDate)
    .eq("status", "confirmed");

  if (resError) {
    throw new Error(resError.message);
  }

  const bookedBySlot = new Map<number, Set<number>>();
  for (const r of reservations || []) {
    if (!bookedBySlot.has(r.time_slot_id)) {
      bookedBySlot.set(r.time_slot_id, new Set());
    }
    bookedBySlot.get(r.time_slot_id)!.add(r.table_id);
  }

  const eligibleTables = activeTables.filter((t) => t.capacity >= partySize);
  const isTargetToday = targetDate === todayMyt;

  const slots: AvailabilitySlot[] = timeSlots.map((slot) => {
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

  return {
    openDates,
    maxCapacity,
    isDateOpen,
    nearestOpenDate,
    activeDate: targetDate,
    slots,
    requestedDate,
    partySize,
    todayMyt,
  };
}
