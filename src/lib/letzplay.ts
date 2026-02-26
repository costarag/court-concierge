import * as cheerio from "cheerio";
import type { CourtAvailability } from "./types";

const BASE_URL = "https://letzplay.me/lemontennisclub/location";
const SPORT_TENNIS = 1;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const TZ = "America/Sao_Paulo";

let cache: { slots: CourtAvailability[]; timestamp: number } | null = null;

const MONTH_MAP: Record<string, number> = {
  Jan: 0, Fev: 1, Mar: 2, Abr: 3, Mai: 4, Jun: 5,
  Jul: 6, Ago: 7, Set: 8, Out: 9, Nov: 10, Dez: 11,
};

function parseSlotText(text: string): { date: string; start: string; end: string } | null {
  const cleaned = text.replace(/\s+/g, " ").trim();
  const match = cleaned.match(
    /(\d{1,2})\/(\w{3})\s*-\s*(\d{2}:\d{2})\s*às\s*(\d{2}:\d{2})/
  );
  if (!match) return null;

  const [, dayStr, monthAbbr, startTime, endTime] = match;
  const month = MONTH_MAP[monthAbbr];
  if (month === undefined) return null;

  const now = new Date();
  let year = now.getFullYear();
  if (month < now.getMonth()) year++;

  const day = parseInt(dayStr, 10);
  const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return { date: dateStr, start: startTime, end: endTime };
}

function parseHTML(html: string): { slots: CourtAvailability[]; nextPagePath: string | null } {
  const $ = cheerio.load(html);
  const slots: CourtAvailability[] = [];

  $(".striped-line").each((_, row) => {
    const infoDiv = $(row).find(".col-xs-7.col-md-4, .pad-rgt-no").first();
    const fullText = infoDiv.text();
    const courtSpan = infoDiv.find(".text-muted").first().text().trim();

    if (!courtSpan.includes("Tênis")) return;

    const parsed = parseSlotText(fullText);
    if (!parsed) return;

    const startIso = `${parsed.date}T${parsed.start}:00`;
    const endIso = `${parsed.date}T${parsed.end}:00`;

    // BRT = -03:00 (Brasília time)
    const startDate = new Date(startIso + "-03:00");
    const endDate = new Date(endIso + "-03:00");

    slots.push({
      court: courtSpan,
      start: startDate.toISOString(),
      end: endDate.toISOString(),
    });
  });

  const nextLink = $(".pagination .next a");
  const nextPagePath = nextLink.length > 0 ? nextLink.attr("href") ?? null : null;

  return { slots, nextPagePath };
}

async function getBrowser() {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    // Serverless environment — use @sparticuz/chromium
    const chromium = await import("@sparticuz/chromium");
    const { chromium: pw } = await import("playwright-core");
    return pw.launch({
      args: chromium.default.args,
      executablePath: await chromium.default.executablePath(),
      headless: true,
    });
  } else {
    // Local dev — use locally installed Chromium
    const { chromium: pw } = await import("playwright-core");
    return pw.launch({
      headless: true,
      // playwright install chromium puts it here
      channel: "chromium",
    });
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getSlotDateParts(startIso: string, endIso: string) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const dayMonth = start.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: TZ,
  });
  const startTime = start.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: TZ,
  });
  const endTime = end.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: TZ,
  });
  return { dayMonth, startTime, endTime };
}

async function ensureLoggedIn(page: import("playwright-core").Page): Promise<boolean> {
  const email = process.env.LETZPLAY_EMAIL;
  const password = process.env.LETZPLAY_PASSWORD;
  if (!email || !password) {
    console.error("Letzplay booking: missing LETZPLAY_EMAIL or LETZPLAY_PASSWORD");
    return false;
  }

  const hasEntrar = await page
    .getByRole("link", { name: /entrar/i })
    .first()
    .isVisible()
    .catch(() => false);

  if (!hasEntrar) {
    return true;
  }

  const entrarLink = page.getByRole("link", { name: /entrar/i }).first();
  await entrarLink.click().catch(() => {});

  const emailInput = page
    .locator('input[type="email"], input[name="email"], input[id*="email" i]')
    .first();
  const passwordInput = page
    .locator('input[type="password"], input[name="password"], input[id*="senha" i]')
    .first();

  await emailInput.waitFor({ state: "visible", timeout: 10000 });
  await emailInput.fill(email);
  await passwordInput.fill(password);

  const submitBtn = page
    .locator("button")
    .filter({ hasText: /entrar|acessar|login/i })
    .first();
  await submitBtn.click();

  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await sleep(1200);

  const stillShowsEntrar = await page
    .getByRole("link", { name: /entrar/i })
    .first()
    .isVisible()
    .catch(() => false);

  if (stillShowsEntrar) {
    console.error("Letzplay booking: login appears to have failed");
    return false;
  }

  return true;
}

async function clickMatchingSlot(
  page: import("playwright-core").Page,
  court: string,
  start: string,
  end: string
): Promise<boolean> {
  const { dayMonth, startTime, endTime } = getSlotDateParts(start, end);

  const candidates = page.locator(".striped-line");
  const candidateCount = await candidates.count();

  for (let i = 0; i < candidateCount; i++) {
    const row = candidates.nth(i);
    const text = await row.innerText().catch(() => "");
    const normalized = text.replace(/\s+/g, " ").trim().toLowerCase();
    const matchCourt = normalized.includes(court.toLowerCase());
    const matchDate = normalized.includes(dayMonth.toLowerCase());
    const matchStart = normalized.includes(startTime.toLowerCase());
    const matchEnd = normalized.includes(endTime.toLowerCase());

    if (!(matchCourt && matchDate && matchStart && matchEnd)) {
      continue;
    }

    const buyBtn = row
      .locator("button, a")
      .filter({ hasText: /comprar|reservar/i })
      .first();
    await buyBtn.click();
    return true;
  }

  console.error(
    `Letzplay booking: no slot match for ${court} on ${dayMonth} ${startTime}-${endTime}`
  );
  return false;
}

async function finalizeCart(page: import("playwright-core").Page): Promise<string | null> {
  const cartTab = page
    .locator("button, a")
    .filter({ hasText: /meu carrinho|carrinho/i })
    .first();
  const cartVisible = await cartTab.isVisible().catch(() => false);
  if (cartVisible) {
    await cartTab.click().catch(() => {});
    await sleep(800);
  }

  const confirmBtn = page
    .locator("button, a")
    .filter({ hasText: /finalizar|confirmar|concluir|pagar/i })
    .first();

  const confirmVisible = await confirmBtn.isVisible().catch(() => false);
  if (!confirmVisible) {
    return null;
  }

  await confirmBtn.click();
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await sleep(1200);

  const html = await page.content();
  const text = html.replace(/\s+/g, " ").toLowerCase();
  const isConfirmed =
    /sucesso|confirmad|reservad|compra realizada|pedido/.test(text) ||
    /historico|histórico/.test(text);

  if (!isConfirmed) {
    return null;
  }

  const idMatch = text.match(/(pedido|reserva|c[óo]digo)\s*#?\s*([a-z0-9-]{4,})/i);
  return idMatch?.[2]?.toUpperCase() ?? null;
}

async function scrapeWithPlaywright(): Promise<CourtAvailability[]> {
  let browser;
  try {
    browser = await getBrowser();
    const context = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      locale: "pt-BR",
    });
    const page = await context.newPage();

    const allSlots: CourtAvailability[] = [];
    let url = `${BASE_URL}?sport=${SPORT_TENNIS}`;
    let pages = 0;
    const maxPages = 5;

    while (url && pages < maxPages) {
      console.log(`Letzplay: navigating to ${url}`);
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });

      // Wait for Cloudflare challenge to resolve (if any)
      await page.waitForSelector(".striped-line, .striped-content", { timeout: 10000 }).catch(() => {
        console.warn("Letzplay: timed out waiting for content");
      });

      const html = await page.content();
      const { slots, nextPagePath } = parseHTML(html);
      allSlots.push(...slots);

      if (nextPagePath) {
        url = `https://letzplay.me${nextPagePath}`;
      } else {
        url = "";
      }
      pages++;
    }

    await browser.close();
    console.log(`Letzplay: scraped ${allSlots.length} tennis slots from ${pages} page(s)`);
    return allSlots;
  } catch (err) {
    console.error("Letzplay Playwright error:", err);
    if (browser) await browser.close().catch(() => {});
    return [];
  }
}

export async function getAvailableCourts(
  _dateStart: string,
  _dateEnd: string
): Promise<CourtAvailability[]> {
  // Return cache if fresh
  if (cache && Date.now() - cache.timestamp < CACHE_TTL_MS) {
    console.log(`Letzplay: returning ${cache.slots.length} cached slots`);
    return cache.slots;
  }

  const scraped = await scrapeWithPlaywright();

  if (scraped.length > 0) {
    cache = { slots: scraped, timestamp: Date.now() };
    return scraped;
  }

  // Return stale cache if scrape failed
  if (cache) {
    console.log(`Letzplay: scrape failed, using stale cache (${cache.slots.length} slots)`);
    return cache.slots;
  }

  console.error("Letzplay: no data available");
  return [];
}

export async function bookCourt(
  court: string,
  start: string,
  end: string
): Promise<{ success: boolean; confirmationId?: string; error?: string }> {
  let browser: Awaited<ReturnType<typeof getBrowser>> | null = null;
  try {
    browser = await getBrowser();
    const context = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      locale: "pt-BR",
    });
    const page = await context.newPage();
    const url = `${BASE_URL}?sport=${SPORT_TENNIS}`;

    console.log(`Letzplay booking: navigating to ${url}`);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.waitForSelector(".striped-line, .striped-content", { timeout: 12000 });

    const loggedIn = await ensureLoggedIn(page);
    if (!loggedIn) {
      return {
        success: false,
        error: "Unable to login to Letzplay. Check LETZPLAY_EMAIL/LETZPLAY_PASSWORD.",
      };
    }

    const selected = await clickMatchingSlot(page, court, start, end);
    if (!selected) {
      return {
        success: false,
        error: "Selected court slot was not found in Letzplay.",
      };
    }

    await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
    await sleep(1000);

    const confirmationId = await finalizeCart(page);
    if (!confirmationId) {
      return {
        success: false,
        error:
          "Could not confirm Letzplay checkout automatically. Please verify payment/confirmation steps on Letzplay.",
      };
    }

    console.log(`Letzplay booking: confirmed with id ${confirmationId}`);
    return {
      success: true,
      confirmationId,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown Letzplay error";
    console.error("Letzplay booking error:", message);
    return {
      success: false,
      error: message,
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}
