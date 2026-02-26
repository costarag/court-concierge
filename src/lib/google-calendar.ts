import { google } from "googleapis";
import type { Slot } from "./types";
import { OWNER } from "@/config";

function getAuth() {
  const credentials = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!credentials) return null;

  const parsed = JSON.parse(credentials);
  return new google.auth.GoogleAuth({
    credentials: parsed,
    scopes: ["https://www.googleapis.com/auth/calendar"],
  });
}

function getCalendarId() {
  return process.env.GOOGLE_CALENDAR_ID ?? "primary";
}

export async function getBusyPeriods(
  timeMin: string,
  timeMax: string
): Promise<{ start: string; end: string }[]> {
  const auth = getAuth();
  if (!auth) return [];

  const calendar = google.calendar({ version: "v3", auth });
  const res = await calendar.freebusy.query({
    requestBody: {
      timeMin,
      timeMax,
      items: [{ id: getCalendarId() }],
    },
  });

  const busy = res.data.calendars?.[getCalendarId()]?.busy ?? [];
  return busy.map((b) => ({
    start: b.start!,
    end: b.end!,
  }));
}

export async function createEvent(
  slot: Slot,
  requesterName?: string,
  requesterEmail?: string
): Promise<string | null> {
  const auth = getAuth();
  if (!auth) return null;

  const calendar = google.calendar({ version: "v3", auth });
  const ownerEmail = OWNER.email;

  const description = [
    `Court: ${slot.court}`,
    `Weather: ${slot.weather.description}, ${slot.weather.temperature}°C`,
    requesterName ? `Booked by: ${requesterName}` : null,
    requesterEmail ? `Contact: ${requesterEmail}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await calendar.events.insert({
    calendarId: getCalendarId(),
    requestBody: {
      summary: `Tennis — ${slot.court}`,
      description,
      start: { dateTime: slot.start, timeZone: "America/Sao_Paulo" },
      end: { dateTime: slot.end, timeZone: "America/Sao_Paulo" },
      attendees: [
        ...(ownerEmail ? [{ email: ownerEmail }] : []),
        ...(requesterEmail ? [{ email: requesterEmail }] : []),
      ],
    },
  });

  return res.data.id ?? null;
}
