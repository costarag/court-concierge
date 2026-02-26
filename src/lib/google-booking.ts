/**
 * Scrapes the owner's Google Calendar Appointment Schedule booking page
 * to extract available time windows. Uses Playwright (same as LetzPlay scraper).
 *
 * Each booking slot on the page is 30 min. We merge consecutive slots into
 * larger availability blocks so merge-slots.ts can check if a 1-hour court
 * slot is fully covered.
 */

const BOOKING_URL =
  process.env.GOOGLE_BOOKING_URL ??
  "https://calendar.google.com/calendar/appointments/schedules/AcZssZ2eUhfXndXTnPTrCnfiB6MjQFz2FOlFIk9WoByuCGcE0hCmHvJEMSKWOizySbsNESnKwV2mymmb";

const SLOT_DURATION_MS = 30 * 60 * 1000; // 30 min per booking slot
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export interface AvailabilityWindow {
  start: string; // ISO
  end: string; // ISO
}

let cache: { windows: AvailabilityWindow[]; timestamp: number } | null = null;

async function getBrowser() {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const chromium = await import("@sparticuz/chromium");
    const { chromium: pw } = await import("playwright-core");
    return pw.launch({
      args: chromium.default.args,
      executablePath: await chromium.default.executablePath(),
      headless: true,
    });
  } else {
    const { chromium: pw } = await import("playwright-core");
    return pw.launch({ headless: true, channel: "chromium" });
  }
}

/**
 * Merge sorted timestamps (each representing a 30-min slot) into
 * contiguous availability windows.
 *
 * E.g. [14:00, 14:30, 15:00, 17:00] →
 *   [{ 14:00–15:30 }, { 17:00–17:30 }]
 */
function mergeSlots(timestamps: number[]): AvailabilityWindow[] {
  if (timestamps.length === 0) return [];

  const sorted = [...timestamps].sort((a, b) => a - b);
  const windows: AvailabilityWindow[] = [];

  let blockStart = sorted[0];
  let blockEnd = sorted[0] + SLOT_DURATION_MS;

  for (let i = 1; i < sorted.length; i++) {
    const slotStart = sorted[i];
    if (slotStart <= blockEnd) {
      // Consecutive or overlapping — extend
      blockEnd = slotStart + SLOT_DURATION_MS;
    } else {
      // Gap — flush previous block
      windows.push({
        start: new Date(blockStart).toISOString(),
        end: new Date(blockEnd).toISOString(),
      });
      blockStart = slotStart;
      blockEnd = slotStart + SLOT_DURATION_MS;
    }
  }

  // Flush last block
  windows.push({
    start: new Date(blockStart).toISOString(),
    end: new Date(blockEnd).toISOString(),
  });

  return windows;
}

async function scrapeBookingPage(): Promise<AvailabilityWindow[]> {
  let browser;
  try {
    browser = await getBrowser();
    const context = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      locale: "pt-BR",
    });
    const page = await context.newPage();

    if (!BOOKING_URL) {
      await browser.close();
      return [];
    }

    console.log("GoogleBooking: navigating to booking page");
    await page.goto(BOOKING_URL, {
      waitUntil: "networkidle",
      timeout: 30000,
    });

    // Wait for time slot buttons to appear
    await page
      .waitForSelector("button.NhEBKc", { timeout: 10000 })
      .catch(() => {
        console.warn("GoogleBooking: timed out waiting for time slots");
      });

    const allTimestamps = new Set<number>();

    // Collect timestamps from initial view
    const collectSlots = async () => {
      const timestamps: number[] = await page.$$eval(
        "button.NhEBKc[data-date-time]",
        (buttons) =>
          buttons.map((b) => parseInt(b.getAttribute("data-date-time")!, 10))
      );
      return timestamps;
    };

    // Initial collection
    for (const ts of await collectSlots()) allTimestamps.add(ts);

    // Click through each enabled date to load all slots
    const enabledDates: string[] = await page.$$eval(
      "[data-date]:not(.P7rTif)",
      (els) =>
        els
          .map((el) => el.getAttribute("data-date")!)
          .filter((d) => d !== null)
    );

    // Click a sample of dates spread across the range to trigger loading
    // (the page often preloads nearby dates, so we don't need every single one)
    const datesToClick = spreadSample(enabledDates, 5);

    for (const dateVal of datesToClick) {
      try {
        await page.click(`[data-date="${dateVal}"]`);
        await page.waitForTimeout(800);
        for (const ts of await collectSlots()) allTimestamps.add(ts);
      } catch {
        // Date cell might not be clickable — skip
      }
    }

    // If there's a "next month" button and we need more dates, click it
    const lastEnabled = enabledDates[enabledDates.length - 1];
    const now = new Date();
    const lookaheadEnd = new Date(now);
    lookaheadEnd.setDate(lookaheadEnd.getDate() + 14);

    if (lastEnabled) {
      const lastDate = parseYYYYMMDD(lastEnabled);
      if (lastDate && lastDate < lookaheadEnd) {
        // Need next month
        try {
          await page.click('[aria-label="Próximo mês"]');
          await page.waitForTimeout(1500);

          const nextMonthDates: string[] = await page.$$eval(
            "[data-date]:not(.P7rTif)",
            (els) =>
              els
                .map((el) => el.getAttribute("data-date")!)
                .filter((d) => d !== null)
          );

          const nextDatesToClick = spreadSample(nextMonthDates, 5);
          for (const dateVal of nextDatesToClick) {
            try {
              await page.click(`[data-date="${dateVal}"]`);
              await page.waitForTimeout(800);
              for (const ts of await collectSlots()) allTimestamps.add(ts);
            } catch {
              // skip
            }
          }
        } catch {
          // Next month button might not exist
        }
      }
    }

    await browser.close();

    const windows = mergeSlots(Array.from(allTimestamps));
    console.log(
      `GoogleBooking: found ${allTimestamps.size} slots → ${windows.length} availability windows`
    );
    return windows;
  } catch (err) {
    console.error("GoogleBooking Playwright error:", err);
    if (browser) await browser.close().catch(() => {});
    return [];
  }
}

/** Parse YYYYMMDD string to Date */
function parseYYYYMMDD(s: string): Date | null {
  if (s.length !== 8) return null;
  const y = parseInt(s.slice(0, 4), 10);
  const m = parseInt(s.slice(4, 6), 10) - 1;
  const d = parseInt(s.slice(6, 8), 10);
  return new Date(y, m, d);
}

/** Pick up to N evenly-spaced items from an array */
function spreadSample<T>(arr: T[], n: number): T[] {
  if (arr.length <= n) return arr;
  const step = arr.length / n;
  const result: T[] = [];
  for (let i = 0; i < n; i++) {
    result.push(arr[Math.floor(i * step)]);
  }
  return result;
}

export async function getOwnerAvailability(): Promise<AvailabilityWindow[]> {
  if (cache && Date.now() - cache.timestamp < CACHE_TTL_MS) {
    console.log(
      `GoogleBooking: returning ${cache.windows.length} cached windows`
    );
    return cache.windows;
  }

  const windows = await scrapeBookingPage();

  if (windows.length > 0) {
    cache = { windows, timestamp: Date.now() };
    return windows;
  }

  // Return stale cache if scrape failed
  if (cache) {
    console.log(
      `GoogleBooking: scrape failed, using stale cache (${cache.windows.length} windows)`
    );
    return cache.windows;
  }

  console.error("GoogleBooking: no availability data");
  return [];
}
