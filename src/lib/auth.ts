import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "mc_admin_session";

function getSessionSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    process.env.ADMIN_PASSWORD ||
    "maison-celadon-dev-secret-key"
  );
}

export function getAdminPassword(): string {
  if (!process.env.ADMIN_PASSWORD) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        "[Admin Auth] ADMIN_PASSWORD is not set. Falling back to default password."
      );
      return "angela&simbabuibui";
    }
    return "angela&simbabuibui";
  }
  return process.env.ADMIN_PASSWORD;
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  };
}

async function hmacSign(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function createAdminSessionToken(): Promise<string> {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7;
  const payload = `admin:${exp}`;
  const sig = await hmacSign(payload, getSessionSecret());
  return `${payload}.${sig}`;
}

export async function verifyAdminSessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const dotIndex = token.lastIndexOf(".");
  if (dotIndex === -1) return false;

  const payload = token.slice(0, dotIndex);
  const sig = token.slice(dotIndex + 1);
  if (!payload.startsWith("admin:")) return false;

  const expStr = payload.slice("admin:".length);
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;

  const expectedSig = await hmacSign(payload, getSessionSecret());
  if (sig.length !== expectedSig.length) return false;

  // Constant-time comparison
  let diff = 0;
  for (let i = 0; i < sig.length; i++) {
    diff |= sig.charCodeAt(i) ^ expectedSig.charCodeAt(i);
  }
  return diff === 0;
}

export async function isAdminAuthenticated(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    return await verifyAdminSessionToken(token);
  } catch {
    return false;
  }
}

export async function getCalendarFeedToken(): Promise<string> {
  const digest = await hmacSign("calendar-feed:v1", getSessionSecret());
  return digest.slice(0, 32);
}

export async function verifyCalendarFeedToken(token: string | null): Promise<boolean> {
  if (!token) return false;
  const expected = await getCalendarFeedToken();
  if (token.length !== expected.length) return false;

  let diff = 0;
  for (let i = 0; i < token.length; i++) {
    diff |= token.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}
