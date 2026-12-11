"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, AlertCircle } from "lucide-react";
import { BotanicalFlourish } from "./BotanicalFlourish";

export function AdminLoginForm({ restaurantName }: { restaurantName: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Invalid password. Please try again.");
        setLoading(false);
        return;
      }

      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="stationery-outer sepia-shadow">
          <div className="stationery-inner px-8 py-10">
            <div className="text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#556B57]">
                Staff &amp; Maître D&apos; Portal
              </p>
              <h1 className="font-serif-display mt-2 text-3xl font-normal text-[#2E2620]">
                {restaurantName}
              </h1>
              <BotanicalFlourish className="my-5" />
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2 border border-red-300 bg-red-50/80 px-3.5 py-2.5 text-xs text-red-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#6E6256]">
                  Admin Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6256]" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full border border-[#DDD2BF] bg-[#FAF6F0] py-2.5 pl-10 pr-3.5 text-sm text-[#2E2620] focus:border-[#556B57] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full border border-[#556B57] bg-[#556B57] py-2.5 text-xs font-bold uppercase tracking-[0.18em] text-[#FFFDF8] transition hover:bg-[#435745] disabled:opacity-50"
              >
                {loading ? "Signing In..." : "Sign In"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
