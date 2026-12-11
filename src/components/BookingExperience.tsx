"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Clock, Users, Sparkles, AlertCircle, Check, X } from "lucide-react";
import type { AvailabilitySlot, SiteSettings } from "@/lib/types";
import { BotanicalFlourish } from "./BotanicalFlourish";

interface BookingExperienceProps {
  settings: SiteSettings;
  initialDate?: string;
}

function formatDateChip(isoDate: string): { weekday: string; monthDay: string } {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    weekday: dt.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
    monthDay: dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
  };
}

export function BookingExperience({ settings, initialDate }: BookingExperienceProps) {
  const router = useRouter();

  const [openDates, setOpenDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(initialDate || "");
  const [partySize, setPartySize] = useState<number>(2);
  const [maxCapacity, setMaxCapacity] = useState<number>(8);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);

  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [redirectNotice, setRedirectNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadAvailability() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams();
        if (selectedDate) params.set("date", selectedDate);
        params.set("partySize", String(partySize));

        const res = await fetch(`/api/availability?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!active) return;

        if (!res.ok) {
          setErrorMsg(data.error || "Unable to load availability.");
          setLoading(false);
          return;
        }

        const dates: string[] = data.openDates || [];
        setOpenDates(dates);
        setMaxCapacity(data.maxCapacity || 0);
        setSlots(data.slots || []);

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
          router.replace(`/?date=${nextDate}`, { scroll: false });
        }

        // Clear selected slot if it's no longer available
        if (selectedSlotId) {
          const stillAvailable = (data.slots || []).some(
            (s: AvailabilitySlot) => s.id === selectedSlotId && s.available
          );
          if (!stillAvailable) setSelectedSlotId(null);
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
  }, [selectedDate, partySize, initialDate, router, selectedSlotId]);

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
      ? "rounded-t-[160px] rounded-b-sm"
      : settings.hero_frame_style === "oval"
      ? "rounded-[999px]"
      : "rounded-sm";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedDate) {
      setErrorMsg("Please select an open dining date.");
      return;
    }
    if (!selectedSlotId) {
      setErrorMsg("Please select an available seating time.");
      return;
    }
    if (!specialRequests.trim() || !guestEmail.trim() || !guestPhone.trim()) {
      setErrorMsg("Please fill in your Full Instagram name, email address, and phone number.");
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
      const instagramName = specialRequests.trim();
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          timeSlotId: selectedSlotId,
          partySize,
          guestName: instagramName,
          guestEmail: guestEmail.trim(),
          guestPhone: guestPhone.trim(),
          specialRequests: null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setShowConfirmModal(false);
        setErrorMsg(data.error || "Could not complete your reservation.");
        setSubmitting(false);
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
    }
  }

  return (
    <main className="min-h-screen px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <div className="stationery-outer sepia-shadow">
          <div className="stationery-inner px-5 py-8 sm:px-12 sm:py-12">
            {/* Header & Hero */}
            <header className="text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#556B57]">
                {settings.eyebrow_tagline}
              </p>
              <h1 className="font-serif-display mt-2 text-4xl font-normal tracking-wide text-[#2E2620] sm:text-5xl">
                {settings.restaurant_name}
              </h1>

              {settings.hero_image_url && (
                <div className="mx-auto mt-7 max-w-xl">
                  <div
                    className={`overflow-hidden border border-[#C8B18E] bg-[#FAF6F0] p-1.5 shadow-sm ${heroFrameClass}`}
                  >
                    <div className={`overflow-hidden ${heroFrameClass}`}>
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

              <BotanicalFlourish className="my-7" />

              <h2 className="font-serif-display text-2xl font-medium text-[#2E2620] sm:text-3xl">
                {settings.booking_title}
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#6E6256]">
                {settings.welcome_subtitle}
              </p>
            </header>

            {redirectNotice && (
              <div className="mt-6 flex items-start gap-2.5 border border-[#C8B18E] bg-[#FAF6F0] px-4 py-3 text-xs text-[#2E2620]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#556B57]" />
                <span>{redirectNotice}</span>
              </div>
            )}

            {errorMsg && (
              <div className="mt-6 flex items-start gap-2.5 border border-red-300 bg-red-50/80 px-4 py-3 text-sm text-red-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <span>{errorMsg}</span>
              </div>
            )}

            {!loading && openDates.length === 0 ? (
              <div className="mt-10 border border-[#DDD2BF] bg-[#FAF6F0] px-6 py-10 text-center">
                <Calendar className="mx-auto h-7 w-7 text-[#556B57]" />
                <p className="font-serif-display mt-3 text-xl text-[#2E2620]">
                  No upcoming dining dates are currently open for reservation. Please check back soon.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-10 space-y-9">
                {/* Section 1: Date */}
                <section>
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#C8B18E] bg-[#FAF6F0] text-xs font-bold text-[#556B57]">
                      1
                    </span>
                    <h3 className="font-serif-display text-xl font-medium text-[#2E2620]">
                      {settings.section_1_title}
                    </h3>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                    {openDates.slice(0, 15).map((d) => {
                      const { weekday, monthDay } = formatDateChip(d);
                      const isSelected = selectedDate === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            setSelectedDate(d);
                            setRedirectNotice(null);
                          }}
                          className={`flex flex-col items-center border px-3 py-2.5 text-center transition ${
                            isSelected
                              ? "border-[#556B57] bg-[#556B57] text-[#FFFDF8] shadow-sm"
                              : "border-[#DDD2BF] bg-[#FAF6F0] text-[#2E2620] hover:border-[#C8B18E] hover:bg-[#F7F2E9]"
                          }`}
                        >
                          <span
                            className={`text-[10px] font-bold uppercase tracking-widest ${
                              isSelected ? "text-[#FAF6F0]/90" : "text-[#6E6256]"
                            }`}
                          >
                            {weekday}
                          </span>
                          <span className="font-serif-display mt-0.5 text-base font-medium">
                            {monthDay}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Section 2: Party Size */}
                <section>
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#C8B18E] bg-[#FAF6F0] text-xs font-bold text-[#556B57]">
                      2
                    </span>
                    <h3 className="font-serif-display text-xl font-medium text-[#2E2620]">
                      {settings.section_2_title}
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {Array.from({ length: Math.max(1, maxCapacity) }, (_, i) => i + 1).map(
                      (num) => {
                        const isSelected = partySize === num;
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setPartySize(num)}
                            className={`flex items-center gap-1.5 border px-4 py-2 text-sm transition ${
                              isSelected
                                ? "border-[#556B57] bg-[#556B57] text-[#FFFDF8]"
                                : "border-[#DDD2BF] bg-[#FAF6F0] text-[#2E2620] hover:border-[#C8B18E]"
                            }`}
                          >
                            <Users className="h-3.5 w-3.5 opacity-75" />
                            <span>
                              {num} {num === 1 ? "Guest" : "Guests"}
                            </span>
                          </button>
                        );
                      }
                    )}
                  </div>
                  {settings.large_party_notice && (
                    <p className="mt-2.5 text-xs italic text-[#6E6256]">
                      {settings.large_party_notice}
                    </p>
                  )}
                </section>

                {/* Section 3: Time Slots */}
                <section>
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#C8B18E] bg-[#FAF6F0] text-xs font-bold text-[#556B57]">
                      3
                    </span>
                    <h3 className="font-serif-display text-xl font-medium text-[#2E2620]">
                      {settings.section_3_title}
                    </h3>
                  </div>

                  {loading ? (
                    <p className="text-sm text-[#6E6256]">Checking available tables...</p>
                  ) : slots.length === 0 ? (
                    <p className="text-sm text-[#6E6256]">
                      No seating times are configured for this date.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {Object.entries(groupedSlots).map(([period, periodSlots]) => (
                        <div key={period}>
                          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#6E6256]">
                            {period}
                          </p>
                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                            {periodSlots.map((slot) => {
                              const isSelected = selectedSlotId === slot.id;
                              return (
                                <button
                                  key={slot.id}
                                  type="button"
                                  disabled={!slot.available}
                                  onClick={() => setSelectedSlotId(slot.id)}
                                  className={`flex items-center justify-between border px-3.5 py-2.5 text-left transition ${
                                    !slot.available
                                      ? "cursor-not-allowed border-[#EAE2D3] bg-[#F7F2E9]/60 text-[#6E6256]/50 line-through"
                                      : isSelected
                                      ? "border-[#556B57] bg-[#556B57] text-[#FFFDF8]"
                                      : "border-[#DDD2BF] bg-[#FAF6F0] text-[#2E2620] hover:border-[#C8B18E]"
                                  }`}
                                >
                                  <span className="flex items-center gap-2 text-sm font-medium">
                                    <Clock className="h-3.5 w-3.5 opacity-75" />
                                    {slot.label}
                                  </span>
                                  {isSelected && <Check className="h-4 w-4" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Section 4: Guest Details */}
                <section>
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#C8B18E] bg-[#FAF6F0] text-xs font-bold text-[#556B57]">
                      4
                    </span>
                    <h3 className="font-serif-display text-xl font-medium text-[#2E2620]">
                      {settings.section_4_title}
                    </h3>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E6256]">
                        Full Instagram name *
                      </label>
                      <input
                        type="text"
                        required
                        value={specialRequests}
                        onChange={(e) => setSpecialRequests(e.target.value)}
                        placeholder="@yourhandle"
                        className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#2E2620] placeholder:text-[#6E6256]/50 focus:border-[#556B57] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E6256]">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={guestEmail}
                        onChange={(e) => setGuestEmail(e.target.value)}
                        placeholder="claire@example.com"
                        className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#2E2620] placeholder:text-[#6E6256]/50 focus:border-[#556B57] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E6256]">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        placeholder="(555) 234-5678"
                        className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#2E2620] placeholder:text-[#6E6256]/50 focus:border-[#556B57] focus:outline-none"
                      />
                    </div>
                  </div>
                </section>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting || !selectedSlotId}
                    className="flex w-full items-center justify-center gap-2 border border-[#556B57] bg-[#556B57] px-6 py-3.5 text-sm font-bold uppercase tracking-[0.18em] text-[#FFFDF8] transition hover:bg-[#435745] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Sparkles className="h-4 w-4" />
                    {submitting ? "Confirming Your Table..." : settings.submit_button_label}
                  </button>
                </div>
              </form>
            )}

            <footer className="mt-10 border-t border-[#DDD2BF] pt-6 text-center">
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#6E6256]">
                {settings.footer_note}
              </p>
            </footer>
          </div>
        </div>
      </div>

      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2E2620]/50 px-4 py-6 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
        >
          <div className="w-full max-w-md">
            <div className="stationery-outer sepia-shadow relative">
              <div className="stationery-inner relative px-6 py-7 sm:px-8">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowConfirmModal(false)}
                  aria-label="Close confirmation modal"
                  className="absolute right-4 top-4 p-1.5 text-[#6E6256] transition hover:text-[#2E2620] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <X className="h-4 w-4" />
                </button>

                <div className="text-center">
                  <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#556B57]">
                    {settings.restaurant_name}
                  </p>
                  <h3
                    id="confirm-modal-title"
                    className="font-serif-display mt-1.5 text-2xl font-medium text-[#2E2620]"
                  >
                    Review Your Reservation
                  </h3>
                  <p className="mt-1 text-xs text-[#6E6256]">
                    Please verify your details before we reserve your table.
                  </p>
                </div>

                <div className="mt-5 border border-[#DDD2BF] bg-[#FAF6F0] p-4 text-sm">
                  <div className="flex justify-between border-b border-[#EAE2D3] py-2">
                    <span className="text-[#6E6256]">Date</span>
                    <span className="font-medium text-[#2E2620]">
                      {selectedDate
                        ? `${formatDateChip(selectedDate).weekday}, ${formatDateChip(selectedDate).monthDay}`
                        : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-[#EAE2D3] py-2">
                    <span className="text-[#6E6256]">Seating Time</span>
                    <span className="font-medium text-[#2E2620]">
                      {slots.find((s) => s.id === selectedSlotId)?.label || "—"}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-[#EAE2D3] py-2">
                    <span className="text-[#6E6256]">Party Size</span>
                    <span className="font-medium text-[#2E2620]">
                      {partySize} {partySize === 1 ? "Guest" : "Guests"}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-[#EAE2D3] py-2">
                    <span className="text-[#6E6256]">Guest Name</span>
                    <span className="font-medium text-[#2E2620]">{specialRequests.trim()}</span>
                  </div>
                  <div className="flex justify-between border-b border-[#EAE2D3] py-2">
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
                    className="flex w-full items-center justify-center gap-2 border border-[#556B57] bg-[#556B57] px-5 py-3 text-xs font-bold uppercase tracking-[0.16em] text-[#FFFDF8] transition hover:bg-[#435745] disabled:cursor-not-allowed disabled:opacity-60"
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
