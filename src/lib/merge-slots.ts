import type { Slot, HourlyWeather, LocationWeather } from "./types";
import { getOwnerAvailability, type AvailabilityWindow } from "./google-booking";
import { getAvailableCourts } from "./letzplay";
import {
  getHourlyForecast,
  getWeatherDescription,
  getCurrentConditions,
} from "./weather";
import { LOOKAHEAD_DAYS } from "@/config";

/**
 * Check if the court slot is fully contained within at least one
 * owner availability window.
 */
function isOwnerAvailable(
  slotStart: Date,
  slotEnd: Date,
  windows: AvailabilityWindow[]
): boolean {
  return windows.some((w) => {
    const wStart = new Date(w.start);
    const wEnd = new Date(w.end);
    return slotStart >= wStart && slotEnd <= wEnd;
  });
}

function findWeather(
  forecast: HourlyWeather[],
  slotStart: Date
): HourlyWeather | undefined {
  const slotHour = slotStart.getTime();
  return forecast.find((f) => {
    const forecastTime = new Date(f.time).getTime();
    return Math.abs(forecastTime - slotHour) < 3600000;
  });
}

export async function getMergedSlots(): Promise<{ slots: Slot[]; locationWeather: LocationWeather | null }> {
  const now = new Date();
  const endDate = new Date(now);
  endDate.setDate(endDate.getDate() + LOOKAHEAD_DAYS);

  const [ownerWindows, courts, forecast] = await Promise.all([
    getOwnerAvailability(),
    getAvailableCourts(now.toISOString(), endDate.toISOString()),
    getHourlyForecast(LOOKAHEAD_DAYS),
  ]);

  const slots: Slot[] = [];

  for (const court of courts) {
    const courtStart = new Date(court.start);
    const courtEnd = new Date(court.end);

    // Skip slots in the past
    if (courtEnd <= now) continue;

    // Skip slots beyond lookahead
    if (courtStart >= endDate) continue;

    // Only show slots where owner is available (if we have availability data)
    if (ownerWindows.length > 0 && !isOwnerAvailable(courtStart, courtEnd, ownerWindows)) {
      continue;
    }

    // Get weather data (no filtering — show all)
    const weather = findWeather(forecast, courtStart);

    const startIso = courtStart.toISOString();
    const endIso = courtEnd.toISOString();

    slots.push({
      id: `${startIso}-${court.court}`.replace(/[^a-zA-Z0-9-]/g, "_"),
      start: startIso,
      end: endIso,
      court: court.court,
      weather: {
        temperature: weather?.temperature ?? 0,
        description: weather
          ? getWeatherDescription(weather.weatherCode)
          : "Sem previsão",
        code: weather?.weatherCode ?? -1,
        rainProbability: weather?.rainProbability ?? 0,
      },
    });
  }

  // Sort by start time
  slots.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

  // Current location weather
  const conditions = getCurrentConditions(forecast);
  const locationWeather: LocationWeather | null = conditions
    ? {
        temperature: conditions.temperature,
        description: getWeatherDescription(conditions.weatherCode),
        code: conditions.weatherCode,
        precipitation24h: conditions.precipitation24h,
      }
    : null;

  return { slots, locationWeather };
}
