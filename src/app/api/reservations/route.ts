import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getSiteSettings } from "@/lib/settings";
import { sendReservationConfirmationEmail } from "@/lib/email";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Reservation service is not configured." },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const {
      date,
      timeSlotId,
      partySize,
      guestName,
      guestEmail,
      guestPhone,
      specialRequests,
    } = body;

    if (!date || !timeSlotId || !partySize || !guestName || !guestEmail || !guestPhone) {
      return NextResponse.json(
        { error: "Please complete all required reservation fields." },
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
    const { data, error } = await supabase.rpc("create_reservation", {
      p_date: String(date),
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

    const origin = request.headers.get("origin") || new URL(request.url).origin;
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
        origin,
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
