import { NextRequest, NextResponse } from "next/server";
import {
  getAvailability,
  InvalidDateFormatError,
  SupabaseNotConfiguredError,
} from "@/lib/availability";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedDate = searchParams.get("date");
    const partySizeParam = Number(searchParams.get("partySize") || "2");
    const partySize =
      Number.isInteger(partySizeParam) && partySizeParam > 0 ? partySizeParam : 2;

    const result = await getAvailability({
      date: requestedDate,
      partySize,
      strictDate: false,
    });

    if (!result.activeDate) {
      return NextResponse.json({
        openDates: result.openDates,
        maxCapacity: result.maxCapacity,
        isDateOpen: false,
        nearestOpenDate: null,
        slots: [],
      });
    }

    return NextResponse.json({
      openDates: result.openDates,
      maxCapacity: result.maxCapacity,
      isDateOpen: result.isDateOpen,
      nearestOpenDate: result.nearestOpenDate,
      activeDate: result.activeDate,
      slots: result.slots,
    });
  } catch (err) {
    if (err instanceof SupabaseNotConfiguredError) {
      return NextResponse.json(
        { error: "Database is not configured." },
        { status: 503 }
      );
    }
    if (err instanceof InvalidDateFormatError) {
      return NextResponse.json(
        { error: err.message },
        { status: 400 }
      );
    }
    console.error("[Availability API] Error:", err);
    return NextResponse.json(
      { error: "Failed to load availability." },
      { status: 500 }
    );
  }
}
