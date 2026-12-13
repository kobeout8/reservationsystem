"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Settings,
  LogOut,
  Plus,
  Trash2,
  Upload,
  Check,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Copy,
  Smartphone,
} from "lucide-react";
import type {
  HeroFrameStyle,
  Reservation,
  RestaurantTable,
  SiteSettings,
  TimeSlot,
} from "@/lib/types";
import { getTodayMyt } from "@/lib/date";

interface AdminDashboardProps {
  initialSettings: SiteSettings;
  calendarFeedToken: string;
}

const emptySubscribe = () => () => {};

async function safeJson(res: Response) {
  return res.json().catch(() => ({}));
}

export function AdminDashboard({ initialSettings, calendarFeedToken }: AdminDashboardProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"reservations" | "settings">("reservations");
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const originHost = useSyncExternalStore(
    emptySubscribe,
    () => window.location.host,
    () => ""
  );

  // Daily Reservations State (MYT)
  const [selectedDate, setSelectedDate] = useState(() => getTodayMyt());
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [activeTables, setActiveTables] = useState<RestaurantTable[]>([]);
  const [activeSlots, setActiveSlots] = useState<TimeSlot[]>([]);
  const [loadingRes, setLoadingRes] = useState(false);

  // Settings State
  const [settings, setSettings] = useState<SiteSettings>(initialSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Open Dates Calendar State
  const [calMonth, setCalMonth] = useState(() => {
    const [y, m] = getTodayMyt().split("-").map(Number);
    return new Date(y, m - 1, 1);
  });
  const [openDates, setOpenDates] = useState<string[]>([]);
  const [bookingCounts, setBookingCounts] = useState<Record<string, number>>({});

  // Tables Management State
  const [allTables, setAllTables] = useState<RestaurantTable[]>([]);
  const [newTableName, setNewTableName] = useState("");
  const [newTableCap, setNewTableCap] = useState(4);

  // Time Slots Management State
  const [allSlots, setAllSlots] = useState<TimeSlot[]>([]);
  const [newSlotLabel, setNewSlotLabel] = useState("");
  const [newSlotTime, setNewSlotTime] = useState("18:00");
  const [newSlotPeriod, setNewSlotPeriod] = useState("Dinner");

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((type: "ok" | "err", msg: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ type, msg });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  const loadDailyReservations = useCallback(
    async (dateStr: string) => {
      setLoadingRes(true);
      try {
        const res = await fetch(`/api/admin/reservations?date=${dateStr}`, { cache: "no-store" });
        if (res.status === 401) {
          router.refresh();
          return;
        }
        const data = await safeJson(res);
        if (res.ok) {
          setReservations(data.reservations || []);
          setActiveTables(data.tables || []);
          setActiveSlots(data.timeSlots || []);
        } else {
          showToast("err", data.error || "Failed to load daily reservations.");
        }
      } catch {
        showToast("err", "Unable to reach server.");
      } finally {
        setLoadingRes(false);
      }
    },
    [router, showToast]
  );

  const loadSettingsData = useCallback(async () => {
    try {
      const [openRes, tablesRes, slotsRes] = await Promise.all([
        fetch("/api/admin/open-dates", { cache: "no-store" }),
        fetch("/api/admin/tables", { cache: "no-store" }),
        fetch("/api/admin/time-slots", { cache: "no-store" }),
      ]);

      if (openRes.status === 401 || tablesRes.status === 401 || slotsRes.status === 401) {
        router.refresh();
        return;
      }

      if (openRes.ok) {
        const d = await safeJson(openRes);
        setOpenDates(d.openDates || []);
        setBookingCounts(d.bookingCounts || {});
      }
      if (tablesRes.ok) {
        const d = await safeJson(tablesRes);
        setAllTables(d.tables || []);
      }
      if (slotsRes.ok) {
        const d = await safeJson(slotsRes);
        setAllSlots(d.timeSlots || []);
      }
    } catch {
      showToast("err", "Failed to load settings data.");
    }
  }, [router, showToast]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      if (activeTab === "reservations") {
        void loadDailyReservations(selectedDate);
      } else {
        void loadSettingsData();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, selectedDate, loadDailyReservations, loadSettingsData]);

  async function handleLogout() {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } finally {
      router.refresh();
    }
  }

  async function handleReservationStatus(id: string, status: "confirmed" | "cancelled") {
    try {
      const res = await fetch("/api/admin/reservations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = await safeJson(res);
      if (res.ok) {
        showToast("ok", `Reservation ${status}.`);
        loadDailyReservations(selectedDate);
      } else {
        showToast("err", data.error || "Failed to update reservation.");
      }
    } catch {
      showToast("err", "Unable to update reservation.");
    }
  }

  // Settings A: Save Branding & Photo
  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await safeJson(res);
      if (res.ok) {
        setSettings(data.settings);
        showToast("ok", "Site settings saved.");
      } else {
        showToast("err", data.error || "Failed to save settings.");
      }
    } catch {
      showToast("err", "Unable to save settings.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        body: formData,
      });
      const data = await safeJson(res);
      if (res.ok && data.url) {
        setSettings((prev) => ({ ...prev, hero_image_url: data.url }));
        showToast("ok", "Photo uploaded. Click Save Branding & Copy to publish.");
      } else {
        showToast("err", data.error || "Photo upload failed.");
      }
    } catch {
      showToast("err", "Photo upload failed.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  // Settings B: Open Dates Calendar (MYT)
  const todayIso = getTodayMyt();
  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      cells.push(`${year}-${mm}-${dd}`);
    }
    return cells;
  }, [calMonth]);

  async function toggleDate(dateStr: string) {
    if (dateStr < todayIso) return;
    const count = bookingCounts[dateStr] || 0;
    if (openDates.includes(dateStr) && count > 0) {
      const confirmed = window.confirm(
        `${dateStr} has ${count} confirmed reservation(s). Closing it will stop new bookings, though existing ones remain. Continue?`
      );
      if (!confirmed) return;
    }

    try {
      const res = await fetch("/api/admin/open-dates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle", date: dateStr }),
      });
      const d = await safeJson(res);
      if (res.ok) {
        setOpenDates((prev) =>
          d.open ? [...prev, dateStr].sort() : prev.filter((x) => x !== dateStr)
        );
      } else {
        showToast("err", d.error || "Failed to update date.");
      }
    } catch {
      showToast("err", "Failed to update date.");
    }
  }

  async function openWeekendsThisMonth() {
    const weekends = calendarDays.filter((d): d is string => {
      if (!d || d < todayIso) return false;
      const [y, m, day] = d.split("-").map(Number);
      const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
      return dow === 0 || dow === 5 || dow === 6;
    });
    if (weekends.length === 0) return;
    try {
      const res = await fetch("/api/admin/open-dates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_many", dates: weekends }),
      });
      const d = await safeJson(res);
      if (res.ok) {
        showToast("ok", "Opened all Fri–Sun dates this month.");
        loadSettingsData();
      } else {
        showToast("err", d.error || "Failed to open weekends.");
      }
    } catch {
      showToast("err", "Failed to open weekends.");
    }
  }

  async function clearMonthDates() {
    const monthDates = calendarDays.filter((d): d is string => Boolean(d && d >= todayIso));
    if (monthDates.length === 0) return;
    try {
      const res = await fetch("/api/admin/open-dates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove_many", dates: monthDates }),
      });
      const d = await safeJson(res);
      if (res.ok) {
        showToast("ok", "Cleared open dates for this month.");
        loadSettingsData();
      } else {
        showToast("err", d.error || "Failed to clear month dates.");
      }
    } catch {
      showToast("err", "Failed to clear month dates.");
    }
  }

  // Settings C: Tables
  async function handleAddTable(e: React.FormEvent) {
    e.preventDefault();
    if (!newTableName.trim()) return;
    try {
      const res = await fetch("/api/admin/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newTableName.trim(),
          capacity: newTableCap,
          sort_order: (allTables.length + 1) * 10,
        }),
      });
      const d = await safeJson(res);
      if (res.ok) {
        setNewTableName("");
        showToast("ok", "Table added.");
        loadSettingsData();
      } else {
        showToast("err", d.error || "Failed to add table.");
      }
    } catch {
      showToast("err", "Failed to add table.");
    }
  }

  async function handleToggleTable(t: RestaurantTable) {
    try {
      const res = await fetch("/api/admin/tables", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...t, is_active: !t.is_active }),
      });
      const d = await safeJson(res);
      if (res.ok) {
        loadSettingsData();
      } else {
        showToast("err", d.error || "Failed to update table.");
      }
    } catch {
      showToast("err", "Failed to update table.");
    }
  }

  async function handleDeleteTable(id: number) {
    try {
      const res = await fetch(`/api/admin/tables?id=${id}`, { method: "DELETE" });
      const d = await safeJson(res);
      if (res.ok) {
        showToast("ok", "Table deleted.");
        loadSettingsData();
      } else {
        showToast("err", d.error || "Cannot delete table.");
      }
    } catch {
      showToast("err", "Failed to delete table.");
    }
  }

  // Settings D: Time Slots
  async function handleAddSlot(e: React.FormEvent) {
    e.preventDefault();
    if (!newSlotLabel.trim()) return;
    try {
      const res = await fetch("/api/admin/time-slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newSlotLabel.trim(),
          start_time: newSlotTime,
          period: newSlotPeriod,
          sort_order: (allSlots.length + 1) * 10,
        }),
      });
      const d = await safeJson(res);
      if (res.ok) {
        setNewSlotLabel("");
        showToast("ok", "Time slot added.");
        loadSettingsData();
      } else {
        showToast("err", d.error || "Failed to add time slot.");
      }
    } catch {
      showToast("err", "Failed to add time slot.");
    }
  }

  async function handleToggleSlot(s: TimeSlot) {
    try {
      const res = await fetch("/api/admin/time-slots", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...s, is_active: !s.is_active }),
      });
      const d = await safeJson(res);
      if (res.ok) {
        loadSettingsData();
      } else {
        showToast("err", d.error || "Failed to update time slot.");
      }
    } catch {
      showToast("err", "Failed to update time slot.");
    }
  }

  async function handleDeleteSlot(id: number) {
    try {
      const res = await fetch(`/api/admin/time-slots?id=${id}`, { method: "DELETE" });
      const d = await safeJson(res);
      if (res.ok) {
        showToast("ok", "Time slot deleted.");
        loadSettingsData();
      } else {
        showToast("err", d.error || "Cannot delete time slot.");
      }
    } catch {
      showToast("err", "Failed to delete time slot.");
    }
  }

  const confirmedReservations = reservations.filter((r) => r.status === "confirmed");
  const totalGuests = confirmedReservations.reduce((sum, r) => sum + r.party_size, 0);
  const totalActiveSeats = allTables
    .filter((t) => t.is_active)
    .reduce((sum, t) => sum + t.capacity, 0);

  return (
    <div className="min-h-screen px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <header className="stationery-outer sepia-shadow mb-6">
          <div className="stationery-inner flex flex-wrap items-center justify-between gap-4 px-6 py-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#556B57]">
                Maître D&apos; Console
              </p>
              <h1 className="font-serif-display text-2xl font-medium text-[#2E2620]">
                {settings.restaurant_name}
              </h1>
            </div>

            <div className="flex items-center gap-3">
              <nav className="flex border border-[#DDD2BF] bg-[#FAF6F0]">
                <button
                  type="button"
                  onClick={() => setActiveTab("reservations")}
                  className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                    activeTab === "reservations"
                      ? "bg-[#556B57] text-[#FFFDF8]"
                      : "text-[#6E6256] hover:text-[#2E2620]"
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  Daily Reservations
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("settings")}
                  className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                    activeTab === "settings"
                      ? "bg-[#556B57] text-[#FFFDF8]"
                      : "text-[#6E6256] hover:text-[#2E2620]"
                  }`}
                >
                  <Settings className="h-3.5 w-3.5" />
                  Settings
                </button>
              </nav>

              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 border border-[#C8B18E] bg-[#FAF6F0] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#2E2620] transition hover:border-red-400 hover:text-red-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </div>
          </div>
        </header>

        {toast && (
          <div
            className={`mb-5 flex items-center gap-2 border px-4 py-3 text-sm ${
              toast.type === "ok"
                ? "border-[#556B57] bg-[#FFFDF8] text-[#2E2620]"
                : "border-red-300 bg-red-50 text-red-900"
            }`}
          >
            {toast.type === "ok" ? (
              <Check className="h-4 w-4 text-[#556B57]" />
            ) : (
              <AlertCircle className="h-4 w-4 text-red-700" />
            )}
            <span>{toast.msg}</span>
          </div>
        )}

        {/* TAB 1: DAILY RESERVATIONS */}
        {activeTab === "reservations" && (
          <div className="space-y-6">
            {/* iPhone Calendar Sync Card */}
            <div className="flex flex-wrap items-center justify-between gap-4 border border-[#C8B18E] bg-[#FAF6F0] px-5 py-3.5">
              <div className="flex items-center gap-3">
                <Smartphone className="h-5 w-5 shrink-0 text-[#556B57]" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#2E2620]">
                    iPhone Calendar Sync
                  </p>
                  <p className="text-xs text-[#6E6256]">
                    Subscribe once to automatically sync confirmed reservations to Apple Calendar.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={
                    originHost
                      ? `webcal://${originHost}/api/calendar/feed?token=${calendarFeedToken}`
                      : `/api/calendar/feed?token=${calendarFeedToken}`
                  }
                  className="border border-[#556B57] bg-[#556B57] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#FFFDF8] transition hover:bg-[#435745]"
                >
                  Subscribe on iPhone Calendar
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const host = originHost || window.location.host;
                    const url = `https://${host}/api/calendar/feed?token=${calendarFeedToken}`;
                    navigator.clipboard?.writeText(url);
                    showToast("ok", "Calendar feed URL copied to clipboard.");
                  }}
                  className="flex items-center gap-1.5 border border-[#C8B18E] bg-[#FFFDF8] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#2E2620] transition hover:border-[#556B57]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Feed URL
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border border-[#DDD2BF] bg-[#FFFDF8] p-5">
              <div className="flex items-center gap-3">
                <label className="text-xs font-bold uppercase tracking-wider text-[#6E6256]">
                  Service Date:
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-1.5 text-sm text-[#2E2620]"
                />
              </div>
              <div className="flex gap-6 text-sm">
                <div>
                  <span className="text-[#6E6256]">Confirmed Bookings: </span>
                  <strong className="text-[#556B57]">{confirmedReservations.length}</strong>
                </div>
                <div>
                  <span className="text-[#6E6256]">Total Covers: </span>
                  <strong className="text-[#556B57]">{totalGuests}</strong>
                </div>
              </div>
            </div>

            {/* Slot Summary Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {activeSlots.map((slot) => {
                const count = confirmedReservations.filter(
                  (r) => r.time_slot_id === slot.id
                ).length;
                return (
                  <div
                    key={slot.id}
                    className="border border-[#DDD2BF] bg-[#FFFDF8] p-3.5 text-center"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-widest text-[#6E6256]">
                      {slot.period}
                    </p>
                    <p className="font-serif-display mt-0.5 text-lg font-medium text-[#2E2620]">
                      {slot.label}
                    </p>
                    <p className="mt-1 text-xs text-[#556B57]">
                      {count} / {activeTables.length} tables
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Table Matrix */}
            <div className="overflow-x-auto border border-[#DDD2BF] bg-[#FFFDF8] p-5">
              <h2 className="font-serif-display mb-3 text-xl font-medium text-[#2E2620]">
                Table Matrix
              </h2>
              {loadingRes ? (
                <p className="text-sm text-[#6E6256]">Loading schedule...</p>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DDD2BF] bg-[#FAF6F0]">
                      <th className="p-2.5 font-bold uppercase tracking-wider text-[#6E6256]">
                        Table (Cap)
                      </th>
                      {activeSlots.map((s) => (
                        <th
                          key={s.id}
                          className="p-2.5 font-bold uppercase tracking-wider text-[#6E6256]"
                        >
                          {s.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeTables.map((t) => (
                      <tr key={t.id} className="border-b border-[#EAE2D3]">
                        <td className="p-2.5 font-medium text-[#2E2620]">
                          {t.name} <span className="text-[#6E6256]">({t.capacity})</span>
                        </td>
                        {activeSlots.map((s) => {
                          const match = confirmedReservations.find(
                            (r) => r.table_id === t.id && r.time_slot_id === s.id
                          );
                          return (
                            <td key={s.id} className="p-2.5">
                              {match ? (
                                <div className="border border-[#556B57]/30 bg-[#556B57]/10 px-2 py-1 text-[#2E2620]">
                                  <div className="font-bold">{match.guest_name}</div>
                                  <div className="text-[10px] text-[#556B57]">
                                    {match.party_size} guests · {match.confirmation_code}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-[#6E6256]/40">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Reservations List */}
            <div className="border border-[#DDD2BF] bg-[#FFFDF8] p-5">
              <h2 className="font-serif-display mb-3 text-xl font-medium text-[#2E2620]">
                Guest List
              </h2>
              {reservations.length === 0 ? (
                <p className="text-sm text-[#6E6256]">No reservations for this date.</p>
              ) : (
                <div className="divide-y divide-[#EAE2D3]">
                  {reservations.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-4 py-3 text-sm"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#2E2620]">{r.guest_name}</span>
                          <span className="text-xs font-bold tracking-wider text-[#556B57]">
                            {r.confirmation_code}
                          </span>
                          {r.status === "cancelled" && (
                            <span className="bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-800">
                              Cancelled
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#6E6256]">
                          {r.time_slots?.label} · {r.party_size} guests ·{" "}
                          {r.restaurant_tables?.name} · {r.guest_email} · {r.guest_phone}
                        </p>
                        {r.special_requests && (
                          <p className="mt-0.5 text-xs italic text-[#556B57]">
                            Note: {r.special_requests}
                          </p>
                        )}
                      </div>
                      <div>
                        {r.status === "confirmed" ? (
                          <button
                            type="button"
                            onClick={() => handleReservationStatus(r.id, "cancelled")}
                            className="border border-red-300 px-3 py-1 text-xs font-bold uppercase text-red-800 hover:bg-red-50"
                          >
                            Cancel
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleReservationStatus(r.id, "confirmed")}
                            className="border border-[#556B57] px-3 py-1 text-xs font-bold uppercase text-[#556B57] hover:bg-[#556B57]/10"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: SETTINGS */}
        {activeTab === "settings" && (
          <div className="space-y-8">
            {/* Panel A: Branding, Titles & Photo */}
            <form
              onSubmit={handleSaveSettings}
              className="border border-[#DDD2BF] bg-[#FFFDF8] p-6"
            >
              <h2 className="font-serif-display text-2xl font-medium text-[#2E2620]">
                A. Branding, Editable Titles &amp; Hero Photo
              </h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                    Restaurant Name
                  </label>
                  <input
                    type="text"
                    value={settings.restaurant_name}
                    onChange={(e) =>
                      setSettings({ ...settings, restaurant_name: e.target.value })
                    }
                    className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                    Eyebrow Tagline
                  </label>
                  <input
                    type="text"
                    value={settings.eyebrow_tagline}
                    onChange={(e) =>
                      setSettings({ ...settings, eyebrow_tagline: e.target.value })
                    }
                    className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                    Booking Main Title
                  </label>
                  <input
                    type="text"
                    value={settings.booking_title}
                    onChange={(e) =>
                      setSettings({ ...settings, booking_title: e.target.value })
                    }
                    className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                    Submit Button Label
                  </label>
                  <input
                    type="text"
                    value={settings.submit_button_label}
                    onChange={(e) =>
                      setSettings({ ...settings, submit_button_label: e.target.value })
                    }
                    className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                    Welcome Subtitle
                  </label>
                  <textarea
                    rows={2}
                    value={settings.welcome_subtitle}
                    onChange={(e) =>
                      setSettings({ ...settings, welcome_subtitle: e.target.value })
                    }
                    className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                    Section 1 Title
                  </label>
                  <input
                    type="text"
                    value={settings.section_1_title}
                    onChange={(e) =>
                      setSettings({ ...settings, section_1_title: e.target.value })
                    }
                    className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                    Section 2 Title
                  </label>
                  <input
                    type="text"
                    value={settings.section_2_title}
                    onChange={(e) =>
                      setSettings({ ...settings, section_2_title: e.target.value })
                    }
                    className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                    Section 3 Title
                  </label>
                  <input
                    type="text"
                    value={settings.section_3_title}
                    onChange={(e) =>
                      setSettings({ ...settings, section_3_title: e.target.value })
                    }
                    className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                    Section 4 Title
                  </label>
                  <input
                    type="text"
                    value={settings.section_4_title}
                    onChange={(e) =>
                      setSettings({ ...settings, section_4_title: e.target.value })
                    }
                    className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                    Large Party Notice
                  </label>
                  <input
                    type="text"
                    value={settings.large_party_notice}
                    onChange={(e) =>
                      setSettings({ ...settings, large_party_notice: e.target.value })
                    }
                    className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                    Footer Note
                  </label>
                  <input
                    type="text"
                    value={settings.footer_note}
                    onChange={(e) => setSettings({ ...settings, footer_note: e.target.value })}
                    className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>

                {/* Photo Upload & Frame Controls */}
                <div className="sm:col-span-2 border-t border-[#EAE2D3] pt-4">
                  <label className="mb-2 block text-xs font-bold uppercase text-[#6E6256]">
                    Hero / Logo Photo (Supabase Storage)
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex cursor-pointer items-center gap-2 border border-[#C8B18E] bg-[#FAF6F0] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#2E2620] hover:border-[#556B57]">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingPhoto ? "Uploading..." : "Upload Photo"}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          hero_image_url: "/images/french-countryside-hero.jpg",
                        })
                      }
                      className="flex items-center gap-1.5 border border-[#DDD2BF] px-3 py-2 text-xs text-[#6E6256] hover:text-[#2E2620]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Default
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettings({ ...settings, hero_image_url: "" })}
                      className="border border-[#DDD2BF] px-3 py-2 text-xs text-red-800 hover:bg-red-50"
                    >
                      Remove Photo
                    </button>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                        Frame Style
                      </label>
                      <select
                        value={settings.hero_frame_style}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            hero_frame_style: e.target.value as HeroFrameStyle,
                          })
                        }
                        className="w-full border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                      >
                        <option value="arch">French Arch</option>
                        <option value="editorial">Editorial Rectangle</option>
                        <option value="oval">Vintage Oval</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold uppercase text-[#6E6256]">
                        Vertical Focal Crop ({settings.hero_focal_y}%)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={settings.hero_focal_y}
                        onChange={(e) =>
                          setSettings({ ...settings, hero_focal_y: Number(e.target.value) })
                        }
                        className="w-full accent-[#556B57]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="border border-[#556B57] bg-[#556B57] px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-[#FFFDF8] hover:bg-[#435745] disabled:opacity-50"
                >
                  {savingSettings ? "Saving..." : "Save Branding & Copy"}
                </button>
              </div>
            </form>

            {/* Panel B: Open Dates Calendar */}
            <div className="border border-[#DDD2BF] bg-[#FFFDF8] p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif-display text-2xl font-medium text-[#2E2620]">
                    B. Open Dates Calendar (Strict Whitelist)
                  </h2>
                  <p className="text-xs text-[#6E6256]">
                    Every date is closed by default unless toggled open below.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={openWeekendsThisMonth}
                    className="border border-[#556B57] px-3 py-1.5 text-xs font-bold uppercase text-[#556B57] hover:bg-[#556B57]/10"
                  >
                    Open All Weekends This Month
                  </button>
                  <button
                    type="button"
                    onClick={clearMonthDates}
                    className="border border-[#DDD2BF] px-3 py-1.5 text-xs font-bold uppercase text-[#6E6256] hover:text-red-800"
                  >
                    Clear Month
                  </button>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-b border-[#EAE2D3] pb-3">
                <button
                  type="button"
                  onClick={() =>
                    setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))
                  }
                  className="p-1.5 hover:bg-[#FAF6F0]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="font-serif-display text-lg font-medium">
                  {calMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))
                  }
                  className="p-1.5 hover:bg-[#FAF6F0]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-xs">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div key={d} className="py-1 font-bold uppercase text-[#6E6256]">
                    {d}
                  </div>
                ))}
                {calendarDays.map((dateStr, idx) => {
                  if (!dateStr) return <div key={`empty-${idx}`} />;
                  const isPast = dateStr < todayIso;
                  const isOpen = openDates.includes(dateStr);
                  const count = bookingCounts[dateStr] || 0;
                  const dayNum = Number(dateStr.split("-")[2]);

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      disabled={isPast}
                      onClick={() => toggleDate(dateStr)}
                      className={`flex flex-col items-center justify-center border py-2 transition ${
                        isPast
                          ? "cursor-not-allowed border-transparent text-[#6E6256]/30"
                          : isOpen
                          ? "border-[#556B57] bg-[#556B57] text-[#FFFDF8]"
                          : "border-[#EAE2D3] bg-[#FAF6F0] text-[#2E2620] hover:border-[#C8B18E]"
                      }`}
                    >
                      <span className="font-medium">{dayNum}</span>
                      {count > 0 && (
                        <span
                          className={`text-[9px] ${
                            isOpen ? "text-[#FAF6F0]" : "text-[#556B57]"
                          }`}
                        >
                          {count} bkg
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Panel C: Dynamic Table Management */}
            <div className="border border-[#DDD2BF] bg-[#FFFDF8] p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif-display text-2xl font-medium text-[#2E2620]">
                    C. Dynamic Table Management
                  </h2>
                  <p className="text-xs text-[#6E6256]">
                    Active Capacity Summary: {allTables.filter((t) => t.is_active).length} active
                    tables · {totalActiveSeats} total seats
                  </p>
                </div>
              </div>

              <form onSubmit={handleAddTable} className="mt-4 flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="Table name (e.g. Terrace 7)"
                  value={newTableName}
                  onChange={(e) => setNewTableName(e.target.value)}
                  className="border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={newTableCap}
                  onChange={(e) => setNewTableCap(Number(e.target.value))}
                  className="w-24 border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1.5 border border-[#556B57] bg-[#556B57] px-4 py-2 text-xs font-bold uppercase text-[#FFFDF8]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Table
                </button>
              </form>

              <div className="mt-4 divide-y divide-[#EAE2D3]">
                {allTables.map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <span className="font-medium text-[#2E2620]">{t.name}</span>{" "}
                      <span className="text-xs text-[#6E6256]">({t.capacity} seats)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleTable(t)}
                        className={`border px-2.5 py-1 text-xs font-bold uppercase ${
                          t.is_active
                            ? "border-[#556B57] text-[#556B57]"
                            : "border-[#DDD2BF] text-[#6E6256]"
                        }`}
                      >
                        {t.is_active ? "Active" : "Disabled"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTable(t.id)}
                        className="p-1.5 text-[#6E6256] hover:text-red-800"
                        title="Delete table"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Panel D: Dynamic Time Slot Management */}
            <div className="border border-[#DDD2BF] bg-[#FFFDF8] p-6">
              <h2 className="font-serif-display text-2xl font-medium text-[#2E2620]">
                D. Dynamic Time Slot Management
              </h2>

              <form onSubmit={handleAddSlot} className="mt-4 flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="Label (e.g. 6:30 PM)"
                  value={newSlotLabel}
                  onChange={(e) => setNewSlotLabel(e.target.value)}
                  className="border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
                <input
                  type="time"
                  value={newSlotTime}
                  onChange={(e) => setNewSlotTime(e.target.value)}
                  className="border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
                <select
                  value={newSlotPeriod}
                  onChange={(e) => setNewSlotPeriod(e.target.value)}
                  className="border border-[#DDD2BF] bg-[#FAF6F0] px-3 py-2 text-sm"
                >
                  <option value="Lunch">Lunch</option>
                  <option value="Afternoon">Afternoon</option>
                  <option value="Dinner">Dinner</option>
                </select>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 border border-[#556B57] bg-[#556B57] px-4 py-2 text-xs font-bold uppercase text-[#FFFDF8]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Slot
                </button>
              </form>

              <div className="mt-4 divide-y divide-[#EAE2D3]">
                {allSlots.map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <span className="font-medium text-[#2E2620]">{s.label}</span>{" "}
                      <span className="text-xs text-[#6E6256]">
                        · {s.period} ({s.start_time})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleSlot(s)}
                        className={`border px-2.5 py-1 text-xs font-bold uppercase ${
                          s.is_active
                            ? "border-[#556B57] text-[#556B57]"
                            : "border-[#DDD2BF] text-[#6E6256]"
                        }`}
                      >
                        {s.is_active ? "Active" : "Disabled"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSlot(s.id)}
                        className="p-1.5 text-[#6E6256] hover:text-red-800"
                        title="Delete time slot"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
