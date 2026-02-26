"use client";

import { useState } from "react";
import type { Slot, BookResponse } from "@/lib/types";
import WeatherIcon from "./WeatherIcon";

type Props = {
  slot: Slot;
  onClose: () => void;
  onBooked: (message: string) => void;
};

export default function BookingModal({ slot, onClose, onBooked }: Props) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startDate = new Date(slot.start);
  const tz = "America/Sao_Paulo";
  const dateStr = startDate.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: tz,
  });
  const timeStr = startDate.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: tz,
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slot,
          requesterName: name || undefined,
          requesterEmail: email || undefined,
        }),
      });

      const data: BookResponse = await res.json();

      if (data.success) {
        onBooked(data.message);
      } else {
        setError(data.message);
      }
    } catch {
      setError("Erro de rede. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-saibro-900/40 p-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-md rounded-2xl border border-saibro-200 bg-white p-6 shadow-2xl shadow-saibro-900/10">
        <h2 className="font-display mb-4 text-xl font-bold text-saibro-900">
          Confirmar reserva
        </h2>

        {/* Slot summary */}
        <div className="mb-5 rounded-xl bg-saibro-50 p-4 text-sm text-saibro-700">
          <p className="font-semibold text-saibro-800">{slot.court}</p>
          <p className="mt-0.5">
            {dateStr} às {timeStr}
          </p>
          <div className="mt-2 flex items-center gap-2 text-saibro-500">
            <WeatherIcon code={slot.weather.code} />
            <span>
              {slot.weather.description}, {slot.weather.temperature}°C
            </span>
          </div>
          <p className="mt-2 text-xs text-saibro-500">
            Inclui reserva da quadra na Lemon e bloqueio na agenda do Ricardo.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="name"
              className="mb-1 block text-sm font-medium text-saibro-700"
            >
              Seu nome{" "}
              <span className="font-normal text-saibro-400">(opcional)</span>
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-saibro-200 bg-saibro-50/50 px-3 py-2 text-sm text-saibro-900 placeholder:text-saibro-300 focus:border-tennis-500 focus:outline-none focus:ring-1 focus:ring-tennis-500"
              placeholder="João"
            />
          </div>
          <div>
            <label
              htmlFor="email"
              className="mb-1 block text-sm font-medium text-saibro-700"
            >
              Seu e-mail{" "}
              <span className="font-normal text-saibro-400">(opcional)</span>
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-saibro-200 bg-saibro-50/50 px-3 py-2 text-sm text-saibro-900 placeholder:text-saibro-300 focus:border-tennis-500 focus:outline-none focus:ring-1 focus:ring-tennis-500"
              placeholder="joao@exemplo.com"
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex gap-3 pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 rounded-lg border border-saibro-200 px-4 py-2.5 text-sm font-medium text-saibro-700 transition hover:bg-saibro-50 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 rounded-lg bg-tennis-600 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-tennis-500 hover:shadow-lg hover:shadow-tennis-500/25 disabled:opacity-50"
            >
              {loading ? "Reservando..." : "Confirmar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
