import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  getSessionCookieOptions,
  isAdminAuthConfigured,
  verifyAdminPassword,
} from "@/lib/auth";
import {
  clearRateLimit,
  getClientIp,
  peekRateLimit,
  recordRateLimitHit,
} from "@/lib/rate-limit";

const LOGIN_LIMIT = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    if (!isAdminAuthConfigured()) {
      return NextResponse.json(
        {
          error:
            "Admin authentication is not configured on this server. Please set ADMIN_PASSWORD and ADMIN_SESSION_SECRET.",
        },
        { status: 503 }
      );
    }

    const clientIp = getClientIp(request);
    const rateKey = `admin-login:${clientIp}`;
    const rateCheck = peekRateLimit(rateKey, LOGIN_LIMIT, LOGIN_WINDOW_MS);

    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error:
            "Too many failed login attempts. Please wait 15 minutes before trying again.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateCheck.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json().catch(() => null);
    const password = body?.password;

    if (!password || typeof password !== "string") {
      return NextResponse.json(
        { error: "Please enter the admin password." },
        { status: 400 }
      );
    }

    const valid = await verifyAdminPassword(password);
    if (!valid) {
      recordRateLimitHit(rateKey, LOGIN_WINDOW_MS);
      return NextResponse.json(
        { error: "Invalid password. Please try again." },
        { status: 401 }
      );
    }

    clearRateLimit(rateKey);
    const token = await createAdminSessionToken();
    const response = NextResponse.json({ ok: true });
    response.cookies.set(ADMIN_COOKIE_NAME, token, getSessionCookieOptions());
    return response;
  } catch (err) {
    console.error("[Admin Login API] Error:", err);
    return NextResponse.json(
      { error: "Authentication service error. Please try again." },
      { status: 500 }
    );
  }
}
