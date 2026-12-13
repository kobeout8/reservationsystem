import { Resend } from "resend";
import type { SiteSettings } from "./types";
import { isValidIsoDate } from "./date";

export const CAFE_DIRECTIONS_VIDEO_URL =
  "https://drive.google.com/file/d/17CyfTI_5ejPBJ9w3g_oX-4HE5MPrqrd0/view?usp=drive_link";
export const CAFE_DIRECTIONS_THUMBNAIL_URL =
  "https://drive.google.com/thumbnail?id=17CyfTI_5ejPBJ9w3g_oX-4HE5MPrqrd0&sz=w1000";

export interface ReservationEmailParams {
  to: string;
  guestName: string;
  confirmationCode: string;
  reservationDate: string;
  timeSlotLabel: string;
  tableName: string;
  partySize: number;
  specialRequests?: string | null;
  settings: SiteSettings;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function formatDisplayDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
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

function renderCafeDirectionsCardHtml(): string {
  return `
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FAF6F0;border:1px solid #C8B18E;margin-bottom:24px;">
                <tr>
                  <td style="padding:20px 22px;text-align:center;">
                    <p style="margin:0 0 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:2.2px;text-transform:uppercase;color:#556B57;">
                      Arrival Guide
                    </p>
                    <h2 style="margin:0 0 14px 0;font-family:Georgia,'Times New Roman',serif;font-size:21px;font-weight:normal;color:#2E2620;">
                      How to find our Cafe
                    </h2>
                    <a href="${CAFE_DIRECTIONS_VIDEO_URL}" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none;border:1px solid #DDD2BF;background-color:#EDE3D2;margin-bottom:16px;">
                      <img src="${CAFE_DIRECTIONS_THUMBNAIL_URL}" alt="Watch video guide: How to find our Cafe" width="500" style="display:block;width:100%;max-width:500px;height:auto;border:0;color:#2E2620;font-family:Georgia,'Times New Roman',serif;font-size:14px;" />
                    </a>
                    <a href="${CAFE_DIRECTIONS_VIDEO_URL}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#556B57;color:#FFFDF8;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;text-decoration:none;padding:12px 24px;border:1px solid #435745;">
                      &#9654; Watch Video: How to find our Cafe
                    </a>
                  </td>
                </tr>
              </table>`.trim();
}

function renderReservationStationeryEmail(options: {
  pageTitle: string;
  kickerLabel: string;
  greetingHtml: string;
  closingNote: string;
  params: ReservationEmailParams;
}): string {
  const { params } = options;
  const formattedDate = formatDisplayDate(params.reservationDate);

  const htmlRestaurantName = escapeHtml(params.settings.restaurant_name);
  const htmlTagline = escapeHtml(params.settings.eyebrow_tagline);
  const htmlGuestName = escapeHtml(params.guestName);
  const htmlCode = escapeHtml(params.confirmationCode);
  const htmlDate = escapeHtml(formattedDate);
  const htmlTime = escapeHtml(params.timeSlotLabel);
  const htmlTable = escapeHtml(params.tableName);
  const htmlFooter = escapeHtml(params.settings.footer_note);
  const directionsCard = renderCafeDirectionsCardHtml();

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(options.pageTitle)} — ${htmlRestaurantName}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F2E9;font-family:Georgia,'Times New Roman',serif;color:#2E2620;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F2E9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#FFFDF8;border:1px solid #C8B18E;padding:6px;">
          <tr>
            <td style="border:1px solid #DDD2BF;padding:36px 32px;">
              <p style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:#556B57;text-align:center;">
                ${htmlTagline}
              </p>
              <h1 style="margin:0 0 12px 0;font-size:32px;font-weight:normal;letter-spacing:0.5px;color:#2E2620;text-align:center;">
                ${htmlRestaurantName}
              </h1>
              <div style="width:64px;height:1px;background-color:#C8B18E;margin:0 auto 24px auto;"></div>

              <p style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#556B57;text-align:center;">
                ${escapeHtml(options.kickerLabel)}
              </p>
              <p style="margin:0 0 24px 0;font-size:16px;line-height:1.6;color:#2E2620;text-align:center;">
                ${options.greetingHtml}
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FAF6F0;border:1px solid #DDD2BF;margin-bottom:24px;">
                <tr>
                  <td style="padding:20px 24px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#2E2620;">
                      <tr>
                        <td style="padding:6px 0;color:#6E6256;width:42%;">Confirmation Code</td>
                        <td style="padding:6px 0;font-weight:bold;letter-spacing:1px;color:#556B57;">${htmlCode}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#6E6256;border-top:1px solid #EAE2D3;">Date</td>
                        <td style="padding:6px 0;border-top:1px solid #EAE2D3;">${htmlDate}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#6E6256;border-top:1px solid #EAE2D3;">Seating Time</td>
                        <td style="padding:6px 0;border-top:1px solid #EAE2D3;">${htmlTime}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#6E6256;border-top:1px solid #EAE2D3;">Party Size</td>
                        <td style="padding:6px 0;border-top:1px solid #EAE2D3;">${params.partySize} ${params.partySize === 1 ? "Guest" : "Guests"}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#6E6256;border-top:1px solid #EAE2D3;">Assigned Table</td>
                        <td style="padding:6px 0;border-top:1px solid #EAE2D3;">${htmlTable}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#6E6256;border-top:1px solid #EAE2D3;">Guest Name</td>
                        <td style="padding:6px 0;border-top:1px solid #EAE2D3;">${htmlGuestName}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              ${directionsCard}

              <p style="margin:0 0 24px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#6E6256;text-align:center;">
                ${escapeHtml(options.closingNote)}
              </p>

              <div style="border-top:1px solid #DDD2BF;padding-top:18px;text-align:center;">
                <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:1.2px;color:#8A7D6E;text-transform:uppercase;">
                  ${htmlFooter}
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
}

export async function sendReservationConfirmationEmail(
  params: ReservationEmailParams
): Promise<{ sent: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("[Email] RESEND_API_KEY is not configured; skipping confirmation email.");
    return { sent: false, error: "RESEND_API_KEY not configured" };
  }

  const resend = new Resend(apiKey);
  const safeRestaurantName = sanitizeHeaderValue(params.settings.restaurant_name);
  const from = sanitizeHeaderValue(
    process.env.RESEND_FROM_EMAIL || `${safeRestaurantName} <onboarding@resend.dev>`
  );
  const subject = sanitizeHeaderValue(
    `Reservation Confirmed (${params.confirmationCode}) — ${safeRestaurantName}`
  );
  const html = renderReservationStationeryEmail({
    pageTitle: "Reservation Confirmed",
    kickerLabel: "Table Reservation Confirmed",
    greetingHtml: `Dear ${escapeHtml(params.guestName)},<br />We are delighted to confirm your upcoming table with us.`,
    closingNote:
      "If your plans change or you need to adjust your party size, please contact us with your confirmation code.",
    params,
  });

  try {
    const { error } = await resend.emails.send({
      from,
      to: params.to,
      subject,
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

export async function sendReservationReminderEmail(
  params: ReservationEmailParams
): Promise<{ sent: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("[Email] RESEND_API_KEY is not configured; skipping reminder email.");
    return { sent: false, error: "RESEND_API_KEY not configured" };
  }

  const resend = new Resend(apiKey);
  const safeRestaurantName = sanitizeHeaderValue(params.settings.restaurant_name);
  const from = sanitizeHeaderValue(
    process.env.RESEND_FROM_EMAIL || `${safeRestaurantName} <onboarding@resend.dev>`
  );
  const subject = sanitizeHeaderValue(
    `Reminder: Your Table Tomorrow (${params.confirmationCode}) — ${safeRestaurantName}`
  );
  const html = renderReservationStationeryEmail({
    pageTitle: "Reservation Reminder",
    kickerLabel: "Friendly Reminder · Tomorrow",
    greetingHtml: `Dear ${escapeHtml(params.guestName)},<br />We look forward to welcoming you tomorrow! Here is a quick reminder of your reservation details and directions to our cafe.`,
    closingNote:
      "If your plans change or you are running late, please let us know using your confirmation code. See you tomorrow!",
    params,
  });

  try {
    const { error } = await resend.emails.send({
      from,
      to: params.to,
      subject,
      html,
    });

    if (error) {
      console.error("[Email] Resend reminder error:", error);
      return { sent: false, error: error.message };
    }

    return { sent: true };
  } catch (err) {
    console.error("[Email] Failed to send reminder email:", err);
    return { sent: false, error: err instanceof Error ? err.message : "Unknown email error" };
  }
}
