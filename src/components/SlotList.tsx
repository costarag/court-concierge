"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import type { Slot, LocationWeather, SlotsResponse } from "@/lib/types";
import SlotCard from "./SlotCard";
import BookingModal from "./BookingModal";
import WeatherIcon from "./WeatherIcon";
import { OWNER, LOCATION } from "@/config";

const TZ = "America/Sao_Paulo";
const WEEKDAYS_PT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** yyyy-MM-dd key in São Paulo timezone */
function dateKey(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("sv-SE", { timeZone: TZ }); // sv-SE gives yyyy-MM-dd
}

function groupByDate(slots: Slot[]): Record<string, Slot[]> {
  const groups: Record<string, Slot[]> = {};
  for (const slot of slots) {
    const key = dateKey(slot.start);
    if (!groups[key]) groups[key] = [];
    groups[key].push(slot);
  }
  return groups;
}

function formatDateHeading(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

function tempoAtras(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "agora";
  if (minutes === 1) return "1 min";
  return `${minutes} min`;
}

function getRainIcon(mm: number): string {
  if (mm === 0) return "\u2728";
  if (mm < 2) return "\uD83D\uDCA7";
  if (mm < 8) return "\uD83D\uDCA7\uD83D\uDCA7";
  return "\uD83D\uDCA7\uD83D\uDCA7\uD83D\uDCA7";
}

/** Seg–Dom weekday labels (Monday-first) */
const WEEKDAYS_HEADER = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

/**
 * Build 14 days (2 full Seg–Dom rows) starting from Monday of the
 * given week offset (0 = this week, 1 = next pair, etc.).
 * Days before today are included but marked as `past`.
 */
const MONTHS_PT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function buildCalendarDays(weekOffset: number): {
  key: string;
  day: number;
  month: string;
  weekday: string;
  past: boolean;
}[] {
  const now = new Date();
  const todayKey = now.toLocaleDateString("sv-SE", { timeZone: TZ });

  // Find Monday of the current week (in São Paulo tz)
  const localNow = new Date(
    now.toLocaleDateString("sv-SE", { timeZone: TZ }) + "T12:00:00"
  );
  const jsDay = localNow.getDay(); // 0=Sun, 1=Mon...
  const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(localNow);
  monday.setDate(monday.getDate() + mondayOffset + weekOffset * 14);

  const days: {
    key: string;
    day: number;
    month: string;
    weekday: string;
    past: boolean;
  }[] = [];

  for (let i = 0; i < 14; i++) {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    const key = d.toLocaleDateString("sv-SE", { timeZone: TZ });
    const wdIndex = d.getDay(); // 0=Sun
    // Map to Mon-first: Mon=0..Sun=6
    const monFirst = wdIndex === 0 ? 6 : wdIndex - 1;

    days.push({
      key,
      day: d.getDate(),
      month: MONTHS_PT[d.getMonth()],
      weekday: WEEKDAYS_HEADER[monFirst],
      past: key < todayKey,
    });
  }
  return days;
}

export default function SlotList() {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [locationWeather, setLocationWeather] =
    useState<LocationWeather | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [activeDay, setActiveDay] = useState<string | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const fetchSlots = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/slots");
      if (!res.ok) throw new Error("Erro ao carregar");
      const data: SlotsResponse = await res.json();
      setSlots(data.slots);
      setLocationWeather(data.locationWeather);
      setGeneratedAt(data.generatedAt);
    } catch {
      setError("Não foi possível carregar os horários. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSlots();
  }, [fetchSlots]);

  function handleBooked(message: string) {
    setSelectedSlot(null);
    setSuccessMessage(message);
    fetchSlots();
    setTimeout(() => setSuccessMessage(null), 5000);
  }

  const grouped = groupByDate(slots);
  const calendarDays = useMemo(() => buildCalendarDays(weekOffset), [weekOffset]);

  // Slot counts per day + max for color scale
  const countByDay = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const day of calendarDays) counts[day.key] = 0;
    for (const slot of slots) {
      const key = dateKey(slot.start);
      if (key in counts) counts[key]++;
    }
    return counts;
  }, [slots, calendarDays]);

  const maxSlots = useMemo(
    () => Math.max(1, ...Object.values(countByDay)),
    [countByDay]
  );

  function handleDayClick(dayKey: string) {
    if (countByDay[dayKey] === 0) return;
    setActiveDay((prev) => (prev === dayKey ? null : dayKey));
    const el = sectionRefs.current[dayKey];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  /** Color class based on slot density */
  function dayColorClass(count: number): string {
    if (count === 0)
      return "bg-saibro-50 text-saibro-300 border-saibro-100 cursor-default";
    const ratio = count / maxSlots;
    if (ratio >= 0.6)
      return "bg-tennis-100 text-tennis-800 border-tennis-300 hover:bg-tennis-200 cursor-pointer";
    if (ratio >= 0.25)
      return "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 cursor-pointer";
    return "bg-tennis-50 text-tennis-700 border-tennis-200 hover:bg-tennis-100 cursor-pointer";
  }

  // Which date groups to show (filtered or all)
  const visibleDates = activeDay
    ? Object.entries(grouped).filter(([d]) => d === activeDay)
    : Object.entries(grouped);

  return (
    <div>
      {/* Header: Jogue 🎾 com [Ricardo] na [Lemon] */}
      <header className="mb-6">
        <h1 className="font-display flex flex-wrap items-center justify-center gap-x-2 gap-y-2 text-center text-2xl font-bold tracking-tight text-saibro-900">
          <span className="whitespace-nowrap">
            Jogue{" "}
            <span
              className="inline-block translate-y-px"
              role="img"
              aria-label="tênis"
            >
              🎾
            </span>{" "}
            com
          </span>
          {/* Ricardo card — WhatsApp green */}
          <a
            href={`https://wa.me/${OWNER.whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            className="group/rc inline-flex h-[52px] items-center gap-2 rounded-xl bg-[#25D366] px-3.5 text-white shadow-md shadow-[#25D366]/20 transition-all hover:bg-[#22c55e] hover:shadow-lg hover:shadow-[#25D366]/30"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 shrink-0"
              fill="currentColor"
            >
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
              <path
                d="M12 2C6.477 2 2 6.477 2 12c0 1.89.525 3.66 1.438 5.168L2 22l4.832-1.438A9.955 9.955 0 0 0 12 22c5.523 0 10-4.477 10-10S17.523 2 12 2z"
                fillRule="evenodd"
                clipRule="evenodd"
              />
            </svg>
            <span className="font-bold">{OWNER.name}</span>
          </a>
          <span className="whitespace-nowrap">na</span>
          {/* Lemon Tennis Club card — saibro with weather */}
          <span className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border border-saibro-200 bg-white px-3.5 py-2 text-center shadow-sm sm:h-[52px] sm:flex-nowrap">
            <span className="flex items-center gap-1.5">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0 text-saibro-400"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
                <circle cx="12" cy="9" r="2.5" />
              </svg>
              <span className="font-bold text-saibro-800">{LOCATION.shortName}</span>
            </span>
            {locationWeather && (
              <>
                <span className="hidden h-5 w-px bg-saibro-200 sm:block" />
                <span className="flex items-center gap-1.5 text-sm font-medium text-saibro-600">
                  <WeatherIcon
                    code={locationWeather.code}
                    className="text-base"
                  />
                  <span>{locationWeather.temperature}°C</span>
                </span>
                <span
                  className="flex items-center gap-1 text-sm text-saibro-500 cursor-default"
                  title={`${locationWeather.precipitation24h}mm acumulados nas últimas 24h`}
                >
                  <span className="text-sm">
                    {getRainIcon(locationWeather.precipitation24h)}
                  </span>
                  <span className="font-medium">
                    {locationWeather.precipitation24h}mm
                  </span>
                </span>
              </>
            )}
            {!locationWeather && loading && (
              <>
                <span className="hidden h-5 w-px bg-saibro-200 sm:block" />
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-4 w-4 animate-pulse rounded-full bg-saibro-100" />
                  <span className="h-4 w-10 animate-pulse rounded bg-saibro-100" />
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-3.5 w-3.5 animate-pulse rounded-full bg-saibro-100" />
                  <span className="h-4 w-10 animate-pulse rounded bg-saibro-100" />
                </span>
              </>
            )}
          </span>
        </h1>
      </header>

      {/* Mini Seg–Dom calendar (2 rows) */}
      <div className="mb-6 rounded-xl border border-saibro-200/80 bg-white/70 p-4 backdrop-blur-sm">
        {/* Header: pagination + filter reset + refresh */}
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setWeekOffset((w) => Math.max(0, w - 1))}
              disabled={weekOffset === 0}
              className="rounded-md p-1 text-saibro-400 transition hover:bg-saibro-50 hover:text-saibro-600 disabled:opacity-30"
              aria-label="Semanas anteriores"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <button
              onClick={() => setWeekOffset((w) => w + 1)}
              className="rounded-md p-1 text-saibro-400 transition hover:bg-saibro-50 hover:text-saibro-600"
              aria-label="Próximas semanas"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
            {activeDay && (
              <button
                onClick={() => setActiveDay(null)}
                className="ml-1 rounded-md bg-saibro-100 px-2 py-0.5 text-xs font-medium text-saibro-600 transition hover:bg-saibro-200"
              >
                ver todos
              </button>
            )}
          </div>
          <button
            onClick={fetchSlots}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-saibro-400 transition hover:bg-saibro-50 hover:text-saibro-600 disabled:opacity-50"
            title="Atualizar horários"
          >
            <svg
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path d="M21 12a9 9 0 1 1-6.219-8.56" />
            </svg>
            {generatedAt && <span>{tempoAtras(generatedAt)}</span>}
          </button>
        </div>

        {/* Weekday header (Seg–Dom) */}
        <div className="grid grid-cols-7 gap-1.5 mb-1.5">
          {WEEKDAYS_HEADER.map((wd) => (
            <div
              key={wd}
              className="text-center text-[10px] font-medium uppercase tracking-wide text-saibro-400"
            >
              {wd}
            </div>
          ))}
        </div>

        {/* Day cells — 2 rows of 7 */}
        <div className="grid grid-cols-7 gap-1.5">
          {calendarDays.map((d) => {
            const count = countByDay[d.key] ?? 0;
            const isActive = activeDay === d.key;
            const isToday =
              d.key ===
              new Date().toLocaleDateString("sv-SE", { timeZone: TZ });
            const disabled = d.past || count === 0;

            return (
              <button
                key={d.key}
                onClick={() => handleDayClick(d.key)}
                disabled={disabled}
                className={`
                  flex h-[52px] flex-col items-center justify-center rounded-lg border text-center transition-all
                  ${d.past ? "bg-saibro-50/50 text-saibro-300/60 border-saibro-100/50 cursor-default opacity-40" : dayColorClass(count)}
                  ${isActive ? "ring-2 ring-tennis-500 ring-offset-1" : ""}
                  ${!d.past && isToday ? "border-saibro-400" : ""}
                `}
              >
                <span
                  className={`text-sm font-bold leading-none ${!d.past && isToday ? "underline underline-offset-2" : ""}`}
                >
                  {d.day}
                </span>
                <span className="text-[10px] font-medium leading-none opacity-50">
                  {d.month}
                </span>
                {count > 0 && !d.past ? (
                  <span className="mt-1 text-[10px] font-medium leading-none opacity-70">
                    🎾 {count}
                  </span>
                ) : (
                  <span className="mt-1 text-[10px] leading-none opacity-0">.</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Banners */}
      {successMessage && (
        <div className="mb-4 rounded-xl border border-tennis-200 bg-tennis-50 p-4 text-sm text-tennis-800">
          {successMessage}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-saibro-300 bg-saibro-100 p-4 text-sm text-saibro-800">
          {error}
        </div>
      )}

      {/* Loading skeleton */}
      {loading && slots.length === 0 && (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-[72px] animate-pulse rounded-xl bg-saibro-100/60"
            />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && slots.length === 0 && !error && (
        <div className="rounded-xl border-2 border-dashed border-saibro-200 p-12 text-center">
          <p className="text-lg font-medium text-saibro-500">
            Nenhum horário disponível
          </p>
          <p className="mt-1 text-sm text-saibro-400">
            Tente atualizar ou volte mais tarde
          </p>
        </div>
      )}

      {/* Slot groups */}
      <div className="space-y-8">
        {visibleDates.map(([date, dateSlots]) => (
          <section
            key={date}
            ref={(el) => {
              sectionRefs.current[date] = el;
            }}
            className="scroll-mt-4"
          >
            <h2 className="font-display mb-3 text-sm font-semibold uppercase tracking-wider text-saibro-500">
              {formatDateHeading(date)}
            </h2>
            <div className="space-y-2">
              {dateSlots.map((slot) => (
                <SlotCard
                  key={slot.id}
                  slot={slot}
                  onBook={setSelectedSlot}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Booking modal */}
      {selectedSlot && (
        <BookingModal
          slot={selectedSlot}
          onClose={() => setSelectedSlot(null)}
          onBooked={handleBooked}
        />
      )}
    </div>
  );
}
