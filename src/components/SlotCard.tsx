"use client";

import type { Slot } from "@/lib/types";
import WeatherIcon from "./WeatherIcon";

type Props = {
  slot: Slot;
  onBook: (slot: Slot) => void;
};

export default function SlotCard({ slot, onBook }: Props) {
  const start = new Date(slot.start);
  const tz = "America/Sao_Paulo";
  const timeStr = start.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: tz,
  });
  const endTime = new Date(slot.end).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: tz,
  });

  return (
    <div className="group rounded-xl border border-saibro-200/80 bg-white/70 p-4 backdrop-blur-sm transition-all hover:border-saibro-300 hover:shadow-md hover:shadow-saibro-200/40">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          {/* Time block */}
          <div className="min-w-[52px] text-center">
            <p className="font-display text-lg font-bold text-saibro-800">
              {timeStr}
            </p>
            <p className="text-[11px] text-saibro-400">{endTime}</p>
          </div>

          <div className="h-10 w-px bg-saibro-200/60" />

          {/* Court & weather */}
          <div className="min-w-0">
            <p className="truncate font-medium text-saibro-800">{slot.court}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-saibro-500">
              <span className="flex items-center gap-1">
                <WeatherIcon code={slot.weather.code} className="text-sm" />
                <span>{slot.weather.temperature}°C</span>
              </span>
              <span className="text-saibro-300">&middot;</span>
              <span>{slot.weather.description}</span>
            </div>
          </div>
        </div>

        <button
          onClick={() => onBook(slot)}
          className="w-full shrink-0 rounded-lg bg-tennis-600 px-3.5 py-2 text-white transition-all hover:bg-tennis-500 hover:shadow-lg hover:shadow-tennis-500/25 active:scale-95 sm:w-auto"
        >
          <span className="text-sm font-semibold">Reservar</span>
        </button>
      </div>
    </div>
  );
}
