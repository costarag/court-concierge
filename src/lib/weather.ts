import type { HourlyWeather } from "./types";
import { LOCATION } from "@/config";

const WMO_DESCRIPTIONS_PT: Record<number, string> = {
  0: "Céu limpo",
  1: "Predominantemente limpo",
  2: "Parcialmente nublado",
  3: "Nublado",
  45: "Névoa",
  48: "Névoa com geada",
  51: "Garoa leve",
  53: "Garoa moderada",
  55: "Garoa intensa",
  56: "Garoa congelante leve",
  57: "Garoa congelante intensa",
  61: "Chuva leve",
  63: "Chuva moderada",
  65: "Chuva forte",
  66: "Chuva congelante leve",
  67: "Chuva congelante forte",
  71: "Neve leve",
  73: "Neve moderada",
  75: "Neve forte",
  77: "Grãos de neve",
  80: "Pancadas leves",
  81: "Pancadas moderadas",
  82: "Pancadas fortes",
  85: "Neve leve intermitente",
  86: "Neve forte intermitente",
  95: "Tempestade",
  96: "Tempestade com granizo leve",
  99: "Tempestade com granizo forte",
};

export function getWeatherDescription(code: number): string {
  return WMO_DESCRIPTIONS_PT[code] ?? "Desconhecido";
}

export async function getHourlyForecast(
  days: number
): Promise<HourlyWeather[]> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(LOCATION.latitude));
  url.searchParams.set("longitude", String(LOCATION.longitude));
  url.searchParams.set("timezone", LOCATION.timezone);
  url.searchParams.set(
    "hourly",
    "temperature_2m,weather_code,precipitation_probability,precipitation"
  );
  url.searchParams.set("forecast_days", String(days));
  url.searchParams.set("past_days", "1");

  const res = await fetch(url.toString(), { next: { revalidate: 1800 } });
  if (!res.ok) return [];

  const data = await res.json();
  const hourly = data.hourly;
  if (!hourly) return [];

  const times: string[] = hourly.time;
  const temps: number[] = hourly.temperature_2m;
  const codes: number[] = hourly.weather_code;
  const rain: number[] = hourly.precipitation_probability;
  const precip: number[] = hourly.precipitation;

  // Open-Meteo returns times in the requested timezone (America/Sao_Paulo = UTC-3).
  // The strings are like "2026-02-25T14:00" without offset, so we must append it
  // so that new Date() interprets them as local São Paulo time, not UTC.
  return times.map((t, i) => ({
    time: new Date(t + "-03:00").toISOString(),
    temperature: temps[i],
    weatherCode: codes[i],
    rainProbability: rain[i],
    precipitation: precip[i] ?? 0,
  }));
}

/**
 * Get current weather conditions and accumulated precipitation in the last 24 hours.
 */
export function getCurrentConditions(forecast: HourlyWeather[]): {
  temperature: number;
  weatherCode: number;
  precipitation24h: number;
} | null {
  const nowMs = Date.now();
  const twentyFourHoursMs = 24 * 3600000;

  // Find the forecast entry closest to now (within 1h)
  let closest: HourlyWeather | null = null;
  let closestDiff = Infinity;
  for (const entry of forecast) {
    const diff = Math.abs(new Date(entry.time).getTime() - nowMs);
    if (diff < closestDiff && diff < 3600000) {
      closest = entry;
      closestDiff = diff;
    }
  }
  if (!closest) return null;

  // Sum precipitation over the last 24h
  let total = 0;
  for (const entry of forecast) {
    const entryMs = new Date(entry.time).getTime();
    if (entryMs >= nowMs - twentyFourHoursMs && entryMs < nowMs) {
      total += entry.precipitation;
    }
  }

  return {
    temperature: closest.temperature,
    weatherCode: closest.weatherCode,
    precipitation24h: Math.round(total * 10) / 10,
  };
}
