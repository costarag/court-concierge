# CourtConcierge

Public booking page to coordinate tennis matches with two booking steps:

1. Reserve a court on **Letzplay** (via Playwright automation)
2. Block the same slot on the owner's **Google Calendar**

The page also shows weather context (Open-Meteo) to help choose better times.
The interface is responsive and optimized for both desktop and mobile screens.

## Screenshot

<img width="373" height="726" alt="image" src="https://github.com/user-attachments/assets/4b343fbe-955a-4acd-bdda-abe26cbbc1a6" />

## What It Does

- Lists upcoming available tennis slots by merging:
  - Letzplay court availability
  - Owner availability windows (Google Appointment Schedule scrape)
  - Open-Meteo hourly weather forecast
- Lets visitors request a booking from the UI
- On booking (`POST /api/book`), the backend:
  - books the court on Letzplay
  - creates a Google Calendar event (if credentials exist)
  - sends confirmation email with `.ics` attachment (if credentials exist)

## Tech Stack

- Next.js 16 (App Router)
- TypeScript
- Tailwind CSS
- Playwright Core (+ Sparticuz Chromium on serverless)

## Local Setup

```bash
bun install
cp .env.example .env.local
# Fill .env.local (see variables below)
bun dev
```

Open `http://localhost:3000`.

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_OWNER_NAME` | No | Owner name shown in UI. |
| `NEXT_PUBLIC_OWNER_WHATSAPP` | No | WhatsApp number for quick contact CTA. |
| `OWNER_EMAIL` | No | Recipient for booking emails and calendar attendee fallback. |
| `NEXT_PUBLIC_VENUE_NAME` | No | Venue full name shown in UI. |
| `NEXT_PUBLIC_VENUE_SHORT_NAME` | No | Venue short label shown in header chip. |
| `NEXT_PUBLIC_VENUE_ADDRESS` | No | Venue address label (display only). |
| `GOOGLE_BOOKING_URL` | No | Public Google Appointment Schedule URL used to scrape owner free windows. |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | No | Google service account JSON as a single-line JSON string. Required to create calendar events. |
| `GOOGLE_CALENDAR_ID` | No | Calendar ID for free/busy + event insert. Defaults to `primary`. |
| `LETZPLAY_EMAIL` | Yes* | Letzplay login email used by booking automation. |
| `LETZPLAY_PASSWORD` | Yes* | Letzplay login password used by booking automation. |
| `RESEND_API_KEY` | No | Resend key for confirmation emails. |

`*` Required for real Letzplay checkout during booking.

## Operational Notes

- If Letzplay credentials are missing, court booking will fail with a clear API error.
- If Google credentials are missing, Letzplay booking can still succeed and calendar creation is skipped.
- If Resend/owner email is missing, booking can still succeed and email is skipped.
- Letzplay pages can change selectors over time; if bookings start failing, inspect `src/lib/letzplay.ts` selectors first.

## API Endpoints

- `GET /api/slots`
  - Returns merged available slots for next 14 days
  - Payload includes `slots`, `locationWeather`, and `generatedAt`
- `POST /api/book`
  - Input: `{ slot, requesterName?, requesterEmail? }`
  - Executes Letzplay booking -> calendar event -> email flow

## Deploy (Vercel)

```bash
vercel deploy
```

Set all needed environment variables in project settings.
