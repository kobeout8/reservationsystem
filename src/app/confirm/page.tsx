import Link from "next/link";
import { CheckCircle2, ArrowLeft } from "lucide-react";
import { getSiteSettings } from "@/lib/settings";
import { isValidIsoDate } from "@/lib/date";
import { BotanicalCrest, BotanicalFlourish, CornerFiligree } from "@/components/BotanicalFlourish";

export const dynamic = "force-dynamic";

function formatDisplayDate(isoDate?: string): string {
  if (!isoDate || !isValidIsoDate(isoDate)) return "—";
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

export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{
    code?: string;
    date?: string;
    time?: string;
    party?: string;
    table?: string;
    name?: string;
    email?: string;
  }>;
}) {
  const [settings, params] = await Promise.all([getSiteSettings(), searchParams]);
  const parsedParty = Number(params.party);
  const partyDisplay =
    Number.isInteger(parsedParty) && parsedParty > 0
      ? `${parsedParty} ${parsedParty === 1 ? "Guest" : "Guests"}`
      : "—";

  return (
    <main className="min-h-screen px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-xl">
        <div className="stationery-outer sepia-shadow">
          <div className="stationery-inner px-6 py-10 text-center sm:px-12">
            <CornerFiligree />
            <BotanicalCrest className="mb-3" />
            <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#556B57]">
              <span className="text-[#C48B84]">✦</span> {settings.eyebrow_tagline}{" "}
              <span className="text-[#C48B84]">✦</span>
            </p>
            <h1 className="font-serif-display mt-2 text-4xl font-normal text-[#2E2620]">
              {settings.restaurant_name}
            </h1>

            <BotanicalFlourish className="my-6" />

            <CheckCircle2 className="mx-auto h-9 w-9 text-[#556B57]" />
            <h2 className="font-serif-display mt-3 text-3xl font-medium text-[#2E2620]">
              Reservation Confirmed
            </h2>
            <p className="font-serif-display mt-2 text-base italic text-[#6E6256]">
              {params.name ? `Thank you, ${params.name}. ` : ""}
              A confirmation email has been sent to{" "}
              <span className="font-medium not-italic text-[#2E2620]">
                {params.email || "your email address"}
              </span>
              .
            </p>

            <div className="mt-7 border border-[#C8B18E] bg-[#F5EDE0] p-5 text-left text-sm">
              <div className="flex justify-between border-b border-dashed border-[#C8B18E]/70 py-2">
                <span className="text-[#6E6256]">Confirmation Code</span>
                <span className="font-bold tracking-wider text-[#556B57]">
                  {params.code || "CONFIRMED"}
                </span>
              </div>
              <div className="flex justify-between border-b border-dashed border-[#C8B18E]/70 py-2">
                <span className="text-[#6E6256]">Date</span>
                <span className="font-medium text-[#2E2620]">
                  {formatDisplayDate(params.date)}
                </span>
              </div>
              <div className="flex justify-between border-b border-dashed border-[#C8B18E]/70 py-2">
                <span className="text-[#6E6256]">Seating Time</span>
                <span className="font-medium text-[#2E2620]">{params.time || "—"}</span>
              </div>
              <div className="flex justify-between border-b border-dashed border-[#C8B18E]/70 py-2">
                <span className="text-[#6E6256]">Party Size</span>
                <span className="font-medium text-[#2E2620]">{partyDisplay}</span>
              </div>
              <div className="flex justify-between border-b border-dashed border-[#C8B18E]/70 py-2">
                <span className="text-[#6E6256]">Assigned Table</span>
                <span className="font-medium text-[#2E2620]">{params.table || "—"}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-[#6E6256]">Guest Name</span>
                <span className="font-medium text-[#2E2620]">{params.name || "—"}</span>
              </div>
            </div>

            <div className="mt-8">
              <Link
                href="/"
                className="inline-flex items-center gap-2 border border-[#C8B18E] bg-[#F5EDE0] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.18em] text-[#2E2620] transition hover:border-[#B88B84] hover:bg-[#FAF1EC] hover:text-[#556B57]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Make Another Reservation
              </Link>
            </div>

            <footer className="mt-8 border-t border-[#D7C3A5] pt-5">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#6E6256]">
                {settings.footer_note}
              </p>
            </footer>
          </div>
        </div>
      </div>
    </main>
  );
}
