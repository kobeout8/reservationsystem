import { Resend } from "resend";
import type { SiteSettings } from "./types";

interface SendConfirmationEmailParams {
  to: string;
  guestName: string;
  confirmationCode: string;
  reservationDate: string;
  timeSlotLabel: string;
  tableName: string;
  partySize: number;
  specialRequests?: string | null;
  settings: SiteSettings;
  origin: string;
}

function formatDisplayDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export async function sendReservationConfirmationEmail(
  params: SendConfirmationEmailParams
): Promise<{ sent: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("[Email] RESEND_API_KEY is not configured; skipping confirmation email.");
    return { sent: false, error: "RESEND_API_KEY not configured" };
  }

  const resend = new Resend(apiKey);
  const from =
    process.env.RESEND_FROM_EMAIL ||
    `${params.settings.restaurant_name} <onboarding@resend.dev>`;
  const formattedDate = formatDisplayDate(params.reservationDate);
  const confirmUrl = `${params.origin}/confirm?code=${encodeURIComponent(
    params.confirmationCode
  )}&date=${encodeURIComponent(params.reservationDate)}&time=${encodeURIComponent(
    params.timeSlotLabel
  )}&party=${params.partySize}&table=${encodeURIComponent(
    params.tableName
  )}&name=${encodeURIComponent(params.guestName)}&email=${encodeURIComponent(
    params.to
  )}`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reservation Confirmed — ${params.settings.restaurant_name}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F2E9;font-family:Georgia,'Times New Roman',serif;color:#2E2620;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F2E9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#FFFDF8;border:1px solid #C8B18E;padding:6px;">
          <tr>
            <td style="border:1px solid #DDD2BF;padding:36px 32px;">
              <p style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:#556B57;text-align:center;">
                ${params.settings.eyebrow_tagline}
              </p>
              <h1 style="margin:0 0 12px 0;font-size:32px;font-weight:normal;letter-spacing:0.5px;color:#2E2620;text-align:center;">
                ${params.settings.restaurant_name}
              </h1>
              <div style="width:64px;height:1px;background-color:#C8B18E;margin:0 auto 24px auto;"></div>

              <p style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#556B57;text-align:center;">
                Table Reservation Confirmed
              </p>
              <p style="margin:0 0 24px 0;font-size:16px;line-height:1.6;color:#2E2620;text-align:center;">
                Dear ${params.guestName},<br />
                We are delighted to confirm your upcoming table with us.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FAF6F0;border:1px solid #DDD2BF;margin-bottom:24px;">
                <tr>
                  <td style="padding:20px 24px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#2E2620;">
                      <tr>
                        <td style="padding:6px 0;color:#6E6256;width:42%;">Confirmation Code</td>
                        <td style="padding:6px 0;font-weight:bold;letter-spacing:1px;color:#556B57;">${params.confirmationCode}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#6E6256;border-top:1px solid #EAE2D3;">Date</td>
                        <td style="padding:6px 0;border-top:1px solid #EAE2D3;">${formattedDate}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#6E6256;border-top:1px solid #EAE2D3;">Seating Time</td>
                        <td style="padding:6px 0;border-top:1px solid #EAE2D3;">${params.timeSlotLabel}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#6E6256;border-top:1px solid #EAE2D3;">Party Size</td>
                        <td style="padding:6px 0;border-top:1px solid #EAE2D3;">${params.partySize} ${params.partySize === 1 ? "Guest" : "Guests"}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#6E6256;border-top:1px solid #EAE2D3;">Assigned Table</td>
                        <td style="padding:6px 0;border-top:1px solid #EAE2D3;">${params.tableName}</td>
                      </tr>
                      ${
                        params.specialRequests
                          ? `<tr>
                              <td style="padding:6px 0;color:#6E6256;border-top:1px solid #EAE2D3;vertical-align:top;">Special Requests</td>
                              <td style="padding:6px 0;border-top:1px solid #EAE2D3;">${params.specialRequests}</td>
                            </tr>`
                          : ""
                      }
                    </table>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 18px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#6E6256;text-align:center;">
                Please click the button below to view and confirm your reservation.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:24px;">
                <tr>
                  <td align="center">
                    <a href="${confirmUrl}" style="display:inline-block;background-color:#556B57;color:#FFFDF8;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;letter-spacing:1.8px;text-transform:uppercase;text-decoration:none;padding:14px 28px;border:1px solid #556B57;">
                      Confirm Reservation
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 24px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#6E6256;text-align:center;">
                If your plans change or you need to adjust your party size, please contact us with your confirmation code.
              </p>

              <div style="border-top:1px solid #DDD2BF;padding-top:18px;text-align:center;">
                <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:1.2px;color:#8A7D6E;text-transform:uppercase;">
                  ${params.settings.footer_note}
                </p>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  try {
    const { error } = await resend.emails.send({
      from,
      to: params.to,
      subject: `Reservation Confirmed (${params.confirmationCode}) — ${params.settings.restaurant_name}`,
      html,
    });

    if (error) {
      console.error("[Email] Resend error:", error);
      return { sent: false, error: error.message };
    }

    return { sent: true };
  } catch (err) {
    console.error("[Email] Failed to send confirmation email:", err);
    return { sent: false, error: err instanceof Error ? err.message : "Unknown email error" };
  }
}
