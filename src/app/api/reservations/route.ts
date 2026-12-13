import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getSiteSettings } from "@/lib/settings";
import { sendReservationConfirmationEmail } from "@/lib/email";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { getCurrentTimeMyt, getTodayMyt, isValidIsoDate } from "@/lib/date";

const RESERVATION_LIMIT = 5;
const RESERVATION_WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request);
  const rateCheck = consumeRateLimit(
    `reservations:${clientIp}`,
    RESERVATION_LIMIT,
    RESERVATION_WINDOW_MS
  );

  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error:
          "You have made too many reservation attempts recently. Please wait 15 minutes and try again.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rateCheck.retryAfterSeconds) },
      }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid reservation request payload." },
        { status: 400 }
      );
    }

    const {
      date,
      timeSlotId,
      partySize,
      guestName,
      guestEmail,
      guestPhone,
      specialRequests,
      website,
    } = body;

    // Honeypot protection: reject if hidden `website` field is non-empty
    if (website !== undefined && website !== null && String(website).trim() !== "") {
      return NextResponse.json(
        { error: "Unable to process reservation request." },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Reservation service is not configured." },
        { status: 503 }
      );
    }

    if (!date || !timeSlotId || !partySize || !guestName || !guestEmail || !guestPhone) {
      return NextResponse.json(
        { error: "Please complete all required reservation fields." },
        { status: 400 }
      );
    }

    const dateStr = String(date).trim();
    if (!isValidIsoDate(dateStr)) {
      return NextResponse.json(
        { error: "Please select a valid reservation date (YYYY-MM-DD)." },
        { status: 400 }
      );
    }

    const todayMyt = getTodayMyt();
    if (dateStr < todayMyt) {
      return NextResponse.json(
        { error: "Cannot book a past date." },
        { status: 400 }
      );
    }

    const parsedPartySize = Number(partySize);
    const parsedSlotId = Number(timeSlotId);

    if (!Number.isInteger(parsedPartySize) || parsedPartySize < 1) {
      return NextResponse.json(
        { error: "Please select a valid party size." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(parsedSlotId) || parsedSlotId < 1) {
      return NextResponse.json(
        { error: "Please select a valid seating time." },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(String(guestEmail).trim())) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // Reject same-day slots whose start_time <= current MYT time
    if (dateStr === todayMyt) {
      const { data: slotRow, error: slotErr } = await supabase
        .from("time_slots")
        .select("start_time, is_active")
        .eq("id", parsedSlotId)
        .maybeSingle();

      if (slotErr) {
        return NextResponse.json({ error: slotErr.message }, { status: 500 });
      }
      if (!slotRow || !slotRow.is_active) {
        return NextResponse.json(
          { error: "Selected seating time is no longer available." },
          { status: 409 }
        );
      }
      const slotStart = String(slotRow.start_time || "").slice(0, 8);
      if (slotStart <= getCurrentTimeMyt()) {
        return NextResponse.json(
          { error: "This seating time has already passed for today." },
          { status: 409 }
        );
      }
    }

    const { data, error } = await supabase.rpc("create_reservation", {
      p_date: dateStr,
      p_time_slot_id: parsedSlotId,
      p_party_size: parsedPartySize,
      p_guest_name: String(guestName).trim(),
      p_guest_email: String(guestEmail).trim(),
      p_guest_phone: String(guestPhone).trim(),
      p_special_requests: specialRequests ? String(specialRequests).trim() : null,
    });

    if (error) {
      return NextResponse.json(
        { error: error.message || "Unable to complete reservation." },
        { status: 409 }
      );
    }

    const created = Array.isArray(data) ? data[0] : data;
    if (!created) {
      return NextResponse.json(
        { error: "Reservation could not be confirmed." },
        { status: 500 }
      );
    }

    const settings = await getSiteSettings();
    const { sent: emailSent, error: emailError } =
      await sendReservationConfirmationEmail({
        to: created.guest_email,
        guestName: created.guest_name,
        confirmationCode: created.confirmation_code,
        reservationDate: created.reservation_date,
        timeSlotLabel: created.time_slot_label,
        tableName: created.table_name,
        partySize: created.party_size,
        specialRequests: created.special_requests,
        settings,
      });

    return NextResponse.json(
      { reservation: created, emailSent, emailError: emailError || null },
      { status: 201 }
    );
  } catch (err) {
    console.error("[Reservations API] Error:", err);
    return NextResponse.json(
      { error: "An unexpected error occurred while booking your table." },
      { status: 500 }
    );
  }
}
