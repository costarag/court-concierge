import type { Slot } from "./types";

function formatICSDate(isoString: string): string {
  return new Date(isoString)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

export function generateICS(
  slot: Slot,
  requesterName?: string,
  requesterEmail?: string
): string {
  const uid = `${slot.id}@tennis-booking`;
  const now = formatICSDate(new Date().toISOString());
  const dtStart = formatICSDate(slot.start);
  const dtEnd = formatICSDate(slot.end);

  const description = [
    `Court: ${slot.court}`,
    `Weather: ${slot.weather.description}\\, ${slot.weather.temperature}°C`,
    `Rain probability: ${slot.weather.rainProbability}%`,
    requesterName ? `Booked by: ${requesterName}` : null,
  ]
    .filter(Boolean)
    .join("\\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tennis Booking//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${now}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:Tennis — ${slot.court}`,
    `DESCRIPTION:${description}`,
    `LOCATION:${slot.court}`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return lines.join("\r\n");
}
