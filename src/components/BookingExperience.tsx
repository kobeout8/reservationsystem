"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, Sparkles, AlertCircle, Check, X, Lock } from "lucide-react";
import type { AvailabilitySlot, SiteSettings } from "@/lib/types";
import { BotanicalCrest, BotanicalFlourish, CornerFiligree } from "./BotanicalFlourish";

interface BookingExperienceProps {
  settings: SiteSettings;
  initialDate?: string;
  initialPartySize?: number;
}

function formatDateChip(isoDate: string): { weekday: string; monthDay: string } {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    weekday: dt.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
    monthDay: dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
  };
}

function ChapterHeading({ numeral, title }: { numeral: string; title: string }) {
  return (
    <div className="mb-5 text-center">
      <div className="mb-1.5 flex items-center justify-center gap-3">
        <span className="h-px w-10 bg-[#C8B18E]/70" />
        <span className="h-1.5 w-1.5 rotate-45 bg-[#C48B84]/70" />
        <span className="font-serif-display text-sm italic tracking-[0.2em] text-[#556B57]">
          {numeral}
        </span>
        <span className="h-1.5 w-1.5 rotate-45 bg-[#C48B84]/70" />
        <span className="h-px w-10 bg-[#C8B18E]/70" />
      </div>
      <h3 className="font-serif-display text-2xl font-medium tracking-wide text-[#2E2620]">
        {title}
      </h3>
    </div>
  );
}

export function BookingExperience({
  settings,
  initialDate,
  initialPartySize,
}: BookingExperienceProps) {
  const router = useRouter();

  const [openDates, setOpenDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(initialDate || "");
  const [partySize, setPartySize] = useState<number>(initialPartySize ?? 2);
  const [maxCapacity, setMaxCapacity] = useState<number>(8);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [website, setWebsite] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [redirectNotice, setRedirectNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadAvailability() {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (selectedDate) params.set("date", selectedDate);
        params.set("partySize", String(partySize));

        const res = await fetch(`/api/availability?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!active) return;

        if (!res.ok) {
          setErrorMsg(data.error || "Unable to load availability.");
          setLoading(false);
          return;
        }

        const dates: string[] = data.openDates || [];
        const serverMaxCap = Number(data.maxCapacity || 0);
        const serverSlots: AvailabilitySlot[] = data.slots || [];

        setOpenDates(dates);
        setMaxCapacity(serverMaxCap);
        setSlots(serverSlots);

        if (serverMaxCap > 0 && partySize > serverMaxCap) {
          setPartySize(serverMaxCap);
        }

        if (dates.length === 0) {
          setSelectedDate("");
          setSelectedSlotId(null);
        } else if (!selectedDate || !dates.includes(selectedDate)) {
          if (initialDate && !dates.includes(initialDate)) {
            setRedirectNotice(
              `The requested date (${initialDate}) is not open. We have selected our next available dining date.`
            );
          }
          const nextDate = data.nearestOpenDate || dates[0];
          setSelectedDate(nextDate);
          setSelectedSlotId(null);
          const nextParams = new URLSearchParams({ date: nextDate });
          if (initialPartySize !== undefined) {
            nextParams.set("partySize", String(partySize));
          }
          router.replace(`/?${nextParams.toString()}`, { scroll: false });
        } else {
          setSelectedSlotId((prev) => {
            if (!prev) return null;
            const stillAvailable = serverSlots.some((s) => s.id === prev && s.available);
            return stillAvailable ? prev : null;
          });
        }
      } catch {
        if (active) setErrorMsg("Unable to connect to reservation service.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAvailability();
    return () => {
      active = false;
    };
  }, [selectedDate, partySize, initialDate, initialPartySize, router, refreshTick]);

  const groupedSlots = useMemo(() => {
    const groups: Record<string, AvailabilitySlot[]> = {};
    for (const slot of slots) {
      const key = slot.period || "Dining";
      if (!groups[key]) groups[key] = [];
      groups[key].push(slot);
    }
    return groups;
  }, [slots]);

  const heroFrameClass =
    settings.hero_frame_style === "arch"
      ? "rounded-t-[170px] rounded-b-sm"
      : settings.hero_frame_style === "oval"
      ? "rounded-[999px]"
      : "rounded-sm";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (loading || maxCapacity === 0) {
      return;
    }
    if (!selectedDate) {
      setErrorMsg("Please select an open dining date.");
      return;
    }
    if (!selectedSlotId) {
      setErrorMsg("Please select an available seating time.");
      return;
    }
    if (!guestName.trim() || !guestEmail.trim() || !guestPhone.trim()) {
      setErrorMsg("Please fill in your full name, email address, and phone number.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(guestEmail.trim())) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    setShowConfirmModal(true);
  }

  async function handleConfirmBooking() {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          timeSlotId: selectedSlotId,
          partySize,
          guestName: guestName.trim(),
          guestEmail: guestEmail.trim(),
          guestPhone: guestPhone.trim(),
          specialRequests: null,
          website,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setShowConfirmModal(false);
        setErrorMsg(data.error || "Could not complete your reservation.");
        setSubmitting(false);
        setRefreshTick((t) => t + 1);
        return;
      }

      const r = data.reservation;
      const query = new URLSearchParams({
        code: r.confirmation_code,
        date: r.reservation_date,
        time: r.time_slot_label,
        party: String(r.party_size),
        table: r.table_name,
        name: r.guest_name,
        email: r.guest_email,
      });
      router.push(`/confirm?${query.toString()}`);
    } catch {
      setShowConfirmModal(false);
      setErrorMsg("An unexpected error occurred. Please try again.");
      setSubmitting(false);
      setRefreshTick((t) => t + 1);
    }
  }

  return (
    <main className="min-h-screen px-4 py-8 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <div className="mb-3 flex justify-start">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#C8B18E] bg-[#FAF6F0]/90 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#6E6256] shadow-xs transition hover:border-[#556B57] hover:text-[#556B57]"
          >
            <Lock className="h-3 w-3" />
            <span>Admin</span>
          </Link>
        </div>
        <div className="stationery-outer sepia-shadow">
          <div className="stationery-inner px-6 py-10 sm:px-14 sm:py-14">
            <CornerFiligree />

            {/* Header & Double-Molded French Salon Hero */}
            <header className="text-center">
              <BotanicalCrest className="mb-3" />
              <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#556B57]">
                <span className="text-[#C48B84]">✦</span> {settings.eyebrow_tagline}{" "}
                <span className="text-[#C48B84]">✦</span>
              </p>
              <h1 className="font-serif-display mt-2.5 text-4xl font-normal tracking-wide text-[#2E2620] sm:text-6xl">
                {settings.restaurant_name}
              </h1>

              {settings.hero_image_url && (
                <div className="mx-auto mt-8 max-w-xl">
                  <div
                    className={`border-2 border-[#BFA37A] bg-[#E9EFE6] p-2 shadow-md ${heroFrameClass}`}
                  >
                    <div className={`overflow-hidden border border-[#C8B18E]/70 ${heroFrameClass}`}>
                      <img
                        src={settings.hero_image_url}
                        alt={settings.restaurant_name}
                        className="h-56 w-full object-cover sm:h-72"
                        style={{ objectPosition: `50% ${settings.hero_focal_y}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}

              <BotanicalFlourish className="my-8" />

              <h2 className="font-serif-display text-3xl font-medium tracking-wide text-[#2E2620] sm:text-4xl">
                {settings.booking_title}
              </h2>
              <p className="font-serif-display mx-auto mt-2 max-w-lg text-base italic leading-relaxed text-[#6E6256]">
                {settings.welcome_subtitle}
              </p>
            </header>

            {redirectNotice && (
              <div className="mt-7 flex items-start gap-2.5 border border-[#C8B18E] bg-[#F5EDE0] px-4 py-3 text-xs text-[#2E2620]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#556B57]" />
                <span>{redirectNotice}</span>
              </div>
            )}

            {errorMsg && (
              <div className="mt-7 flex items-start gap-2.5 border border-[#C48B84] bg-[#FAF1EC] px-4 py-3 text-sm text-[#7A3530]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#A14B44]" />
                <span>{errorMsg}</span>
              </div>
            )}

            {!loading && openDates.length === 0 ? (
              <div className="mt-10 border border-[#C8B18E] bg-[#F5EDE0] px-6 py-12 text-center">
                <Calendar className="mx-auto h-7 w-7 text-[#556B57]" />
                <p className="font-serif-display mt-3 text-2xl text-[#2E2620]">
                  No upcoming dining dates are currently open for reservation. Please check back soon.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-12 space-y-10">
                {/* Chapter I: Date */}
                <section>
                  <ChapterHeading numeral="I" title={settings.section_1_title} />
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                    {openDates.slice(0, 15).map((d) => {
                      const { weekday, monthDay } = formatDateChip(d);
                      const isSelected = selectedDate === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            if (d !== selectedDate) {
                              setSelectedDate(d);
                              setSelectedSlotId(null);
                              setErrorMsg(null);
                            }
                            setRedirectNotice(null);
                          }}
                          className={`flex flex-col items-center rounded-t-2xl rounded-b-sm border px-3 py-3 text-center transition ${
                            isSelected
                              ? "border-[#556B57] bg-[#556B57] text-[#FFFDF8] shadow-md ring-1 ring-inset ring-[#E5D3B3]/60"
                              : "border-[#C8B18E] bg-[#F5EDE0] text-[#2E2620] hover:border-[#B88B84] hover:bg-[#FAF1EC]"
                          }`}
                        >
                          <span
                            className={`text-[10px] font-bold uppercase tracking-[0.2em] ${
                              isSelected ? "text-[#FAF6F0]/90" : "text-[#6E6256]"
                            }`}
                          >
                            {weekday}
                          </span>
                          <span className="font-serif-display mt-0.5 text-lg font-medium">
                            {monthDay}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <div className="border-t border-dashed border-[#D7C3A5]" />

                {/* Chapter II: Party Size */}
                <section>
                  <ChapterHeading numeral="II" title={settings.section_2_title} />
                  {maxCapacity === 0 && !loading ? (
                    <p className="text-center text-sm italic text-[#6E6256]">
                      No tables are currently available for online booking.
                    </p>
                  ) : (
                    <div className="flex flex-wrap justify-center gap-2.5">
                      {Array.from({ length: maxCapacity }, (_, i) => i + 1).map((num) => {
                        const isSelected = partySize === num;
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() => {
                              setPartySize(num);
                              setErrorMsg(null);
                            }}
                            className={`rounded-full border px-5 py-2 text-sm transition ${
                              isSelected
                                ? "border-[#556B57] bg-[#556B57] text-[#FFFDF8] shadow-sm ring-1 ring-inset ring-[#E5D3B3]/60"
                                : "border-[#C8B18E] bg-[#F5EDE0] text-[#2E2620] hover:border-[#B88B84] hover:bg-[#FAF1EC]"
                            }`}
                          >
                            <span className="font-serif-display mr-1 text-base italic font-semibold">
                              {num}
                            </span>
                            <span className="text-xs uppercase tracking-wider">
                              {num === 1 ? "Guest" : "Guests"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {settings.large_party_notice && (
                    <p className="mx-auto mt-4 max-w-lg border border-[#C48B84]/45 bg-[#FAF1EC]/80 px-4 py-2.5 text-center text-xs italic text-[#6E6256]">
                      {settings.large_party_notice}
                    </p>
                  )}
                </section>

                <div className="border-t border-dashed border-[#D7C3A5]" />

                {/* Chapter III: Time Slots */}
                <section>
                  <ChapterHeading numeral="III" title={settings.section_3_title} />

                  {loading ? (
                    <p className="text-center text-sm italic text-[#6E6256]">
                      Checking available salon tables...
                    </p>
                  ) : slots.length === 0 ? (
                    <p className="text-center text-sm italic text-[#6E6256]">
                      No seating times are configured for this date.
                    </p>
                  ) : (
                    <div className="space-y-6">
                      {Object.entries(groupedSlots).map(([period, periodSlots]) => (
                        <div key={period}>
                          <p className="font-serif-display mb-3 text-center text-base italic tracking-wide text-[#556B57]">
                            — {period} Service —
                          </p>
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {periodSlots.map((slot) => {
                              const isSelected = selectedSlotId === slot.id;
                              return (
                                <button
                                  key={slot.id}
                                  type="button"
                                  disabled={!slot.available}
                                  onClick={() => setSelectedSlotId(slot.id)}
                                  className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition ${
                                    !slot.available
                                      ? "cursor-not-allowed border-[#E2D6C1] bg-[#F5EDE0]/50 text-[#6E6256]/45 line-through"
                                      : isSelected
                                      ? "border-[#556B57] bg-[#556B57] text-[#FFFDF8] shadow-sm ring-1 ring-inset ring-[#E5D3B3]/60"
                                      : "border-[#C8B18E] bg-[#F5EDE0] text-[#2E2620] hover:border-[#B88B84] hover:bg-[#FAF1EC]"
                                  }`}
                                >
                                  <span className="font-serif-display text-base font-medium tracking-wide">
                                    {slot.label}
                                  </span>
                                  {isSelected && <Check className="h-4 w-4 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <div className="border-t border-dashed border-[#D7C3A5]" />

                {/* Chapter IV: Guest Details */}
                <section>
                  <ChapterHeading numeral="IV" title={settings.section_4_title} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.18em] text-[#6E6256]">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full rounded-sm border border-[#C8B18E] bg-[#F7F1E6] px-4 py-2.5 text-sm text-[#2E2620] placeholder:text-[#6E6256]/55 focus:border-[#556B57] focus:bg-[#FCF8F0] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.18em] text-[#6E6256]">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={guestEmail}
                        onChange={(e) => setGuestEmail(e.target.value)}
                        placeholder="claire@example.com"
                        className="w-full rounded-sm border border-[#C8B18E] bg-[#F7F1E6] px-4 py-2.5 text-sm text-[#2E2620] placeholder:text-[#6E6256]/55 focus:border-[#556B57] focus:bg-[#FCF8F0] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.18em] text-[#6E6256]">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        placeholder="(555) 234-5678"
                        className="w-full rounded-sm border border-[#C8B18E] bg-[#F7F1E6] px-4 py-2.5 text-sm text-[#2E2620] placeholder:text-[#6E6256]/55 focus:border-[#556B57] focus:bg-[#FCF8F0] focus:outline-none"
                      />
                    </div>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
                    >
                      <label htmlFor="website">Website</label>
                      <input
                        id="website"
                        name="website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                      />
                    </div>
                  </div>
                </section>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading || submitting || !selectedSlotId || maxCapacity === 0}
                    className="salon-seal-btn flex w-full items-center justify-center gap-2.5 px-6 py-4 text-xs font-bold uppercase tracking-[0.22em] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Sparkles className="h-4 w-4" />
                    {submitting ? "Confirming Your Table..." : settings.submit_button_label}
                  </button>
                </div>
              </form>
            )}

            <footer className="mt-12 border-t border-[#D7C3A5] pt-6 text-center">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#6E6256]">
                {settings.footer_note}
              </p>
            </footer>
          </div>
        </div>
      </div>

      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2E2620]/55 px-4 py-6 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
        >
          <div className="w-full max-w-md">
            <div className="stationery-outer sepia-shadow relative">
              <div className="stationery-inner relative px-6 py-8 sm:px-8">
                <CornerFiligree />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowConfirmModal(false)}
                  aria-label="Close confirmation modal"
                  className="absolute right-4 top-4 z-10 p-1.5 text-[#6E6256] transition hover:text-[#2E2620] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <X className="h-4 w-4" />
                </button>

                <div className="text-center">
                  <BotanicalCrest className="mb-2" />
                  <p className="text-[10px] font-bold uppercase tracking-[0.26em] text-[#556B57]">
                    {settings.restaurant_name}
                  </p>
                  <h3
                    id="confirm-modal-title"
                    className="font-serif-display mt-1.5 text-2xl font-medium text-[#2E2620]"
                  >
                    Review Your Reservation
                  </h3>
                  <p className="font-serif-display mt-1 text-sm italic text-[#6E6256]">
                    Please verify your details before we reserve your table.
                  </p>
                </div>

                <div className="mt-5 border border-[#C8B18E] bg-[#F5EDE0] p-4 text-sm">
                  <div className="flex justify-between border-b border-dashed border-[#C8B18E]/70 py-2">
                    <span className="text-[#6E6256]">Date</span>
                    <span className="font-medium text-[#2E2620]">
                      {selectedDate
                        ? `${formatDateChip(selectedDate).weekday}, ${formatDateChip(selectedDate).monthDay}`
                        : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-dashed border-[#C8B18E]/70 py-2">
                    <span className="text-[#6E6256]">Seating Time</span>
                    <span className="font-medium text-[#2E2620]">
                      {slots.find((s) => s.id === selectedSlotId)?.label || "—"}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-dashed border-[#C8B18E]/70 py-2">
                    <span className="text-[#6E6256]">Party Size</span>
                    <span className="font-medium text-[#2E2620]">
                      {partySize} {partySize === 1 ? "Guest" : "Guests"}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-dashed border-[#C8B18E]/70 py-2">
                    <span className="text-[#6E6256]">Guest Name</span>
                    <span className="font-medium text-[#2E2620]">{guestName.trim()}</span>
                  </div>
                  <div className="flex justify-between border-b border-dashed border-[#C8B18E]/70 py-2">
                    <span className="text-[#6E6256]">Email Address</span>
                    <span className="font-medium text-[#2E2620]">{guestEmail.trim()}</span>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-[#6E6256]">Phone Number</span>
                    <span className="font-medium text-[#2E2620]">{guestPhone.trim()}</span>
                  </div>
                </div>

                <div className="mt-6">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmBooking}
                    className="salon-seal-btn flex w-full items-center justify-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-[0.16em] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {submitting
                      ? "Reserving Your Table..."
                      : "Yes, I want to make a reservation"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
