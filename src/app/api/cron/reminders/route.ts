import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthConfigured, isAdminAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getSiteSettings } from "@/lib/settings";
import { sendReservationReminderEmail } from "@/lib/email";
import { getOffsetDateMyt } from "@/lib/date";

export const dynamic = "force-dynamic";

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function handleReminders(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim() || "";
  const adminConfigured = isAdminAuthConfigured();

  // Fail closed if neither CRON_SECRET nor admin auth is configured
  if (!cronSecret && !adminConfigured) {
    return NextResponse.json(
      { error: "Cron reminder authentication is not configured." },
      { status: 503 }
    );
  }

  let authorized = false;

  if (cronSecret) {
    const authHeader = request.headers.get("authorization") || "";
    const expected = `Bearer ${cronSecret}`;
    if (constantTimeEqual(authHeader, expected)) {
      authorized = true;
    }
  }

  if (!authorized && adminConfigured) {
    if (await isAdminAuthenticated()) {
      authorized = true;
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  try {
    const targetDate = getOffsetDateMyt(1);
    const supabase = getSupabaseAdmin();

    const [settings, resResult] = await Promise.all([
      getSiteSettings(),
      supabase
        .from("reservations")
        .select("*, time_slots(label, period), restaurant_tables(name, capacity)")
        .eq("reservation_date", targetDate)
        .eq("status", "confirmed")
        .is("reminder_sent_at", null)
        .order("created_at", { ascending: true }),
    ]);

    if (resResult.error) {
      return NextResponse.json({ error: resResult.error.message }, { status: 500 });
    }

    const rows = resResult.data || [];
    let sent = 0;
    let failed = 0;

    for (const r of rows) {
      const slot = r.time_slots as { label?: string; period?: string } | null;
      const table = r.restaurant_tables as { name?: string; capacity?: number } | null;

      const result = await sendReservationReminderEmail({
        to: r.guest_email,
        guestName: r.guest_name,
        confirmationCode: r.confirmation_code,
        reservationDate: r.reservation_date,
        timeSlotLabel: slot?.label || "Seating",
        tableName: table?.name || `Table ${r.table_id}`,
        partySize: r.party_size,
        specialRequests: r.special_requests,
        settings,
      });

      if (result.sent) {
        const { error: updateErr } = await supabase
          .from("reservations")
          .update({ reminder_sent_at: new Date().toISOString() })
          .eq("id", r.id);

        if (updateErr) {
          console.error("[Cron Reminders] Failed to mark reminder_sent_at:", updateErr);
          failed += 1;
        } else {
          sent += 1;
        }
      } else {
        failed += 1;
      }
    }

    return NextResponse.json({
      ok: true,
      targetDate,
      total: rows.length,
      sent,
      failed,
    });
  } catch (err) {
    console.error("[Cron Reminders] Error:", err);
    return NextResponse.json(
      { error: "Failed to process reservation reminders." },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return handleReminders(request);
}

export async function POST(request: NextRequest) {
  return handleReminders(request);
}
