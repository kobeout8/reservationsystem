import Link from "next/link";
import { BotanicalFlourish } from "@/components/BotanicalFlourish";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="stationery-outer sepia-shadow">
          <div className="stationery-inner px-8 py-12 text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#556B57]">
              Page Not Found
            </p>
            <h1 className="font-serif-display mt-2 text-4xl font-normal text-[#2E2620]">
              404
            </h1>
            <BotanicalFlourish className="my-5" />
            <p className="text-sm text-[#6E6256]">
              The page you are looking for could not be found.
            </p>
            <div className="mt-7">
              <Link
                href="/"
                className="inline-block border border-[#556B57] bg-[#556B57] px-6 py-2.5 text-xs font-bold uppercase tracking-[0.18em] text-[#FFFDF8] transition hover:bg-[#435745]"
              >
                Return to Reservations
              </Link>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
