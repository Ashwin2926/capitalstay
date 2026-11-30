#!/usr/bin/env node
/**
 * Checkout hand-off test for www.capitalstayuae.com -> booking.capitalstayuae.com.
 *
 * Read-only: it opens pages and clicks "Book now" on OUR site, but never fills a form,
 * never clicks the booking site's Book/Pay buttons, and never pays.
 *
 * Setup (once, on your computer):
 *   npm install --no-save playwright
 *   npx playwright install chromium
 *
 * Run:
 *   npm run test:checkout                         # picks a home and the first open 2-night stay
 *   npm run test:checkout -- --id 389019          # a specific home
 *   npm run test:checkout -- --id 389019 --start 2026-12-12 --end 2026-12-14 --guests 2
 *   npm run test:checkout -- --headed             # watch it in a real browser window
 *
 * Output: a report in the terminal plus screenshots and report.json in test-results/checkout-<time>/
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  try {
    ({ chromium } = createRequire(import.meta.url)("playwright")); // global install via NODE_PATH
  } catch {
    chromium = null;
  }
}
if (!chromium) {
  console.error("Playwright isn't installed. Run:\n  npm install --no-save playwright\n  npx playwright install chromium");
  process.exit(1);
}

// ---------------------------------------------------------------- options

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : fallback;
};
const SITE = opt("site", "https://www.capitalstayuae.com").replace(/\/$/, "");
const BOOKING = opt("booking", "https://booking.capitalstayuae.com").replace(/\/$/, "");
const HEADED = args.includes("--headed");
const GUESTS = Number(opt("guests", "2"));
let ID = opt("id", null);
let START = opt("start", null);
let END = opt("end", null);

const outDir = join("test-results", `checkout-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}`);
mkdirSync(outDir, { recursive: true });

const report = { site: SITE, booking: BOOKING, steps: [] };
const log = (step, ok, detail) => {
  const mark = ok === true ? "PASS" : ok === false ? "FAIL" : "INFO";
  console.log(`\n[${mark}] ${step}`);
  if (detail) console.log("       " + String(detail).split("\n").join("\n       "));
  report.steps.push({ step, result: mark, detail });
};

// ---------------------------------------------------------------- helpers

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};

async function api(params) {
  const res = await fetch(`${SITE}/api/hostaway.php?${new URLSearchParams(params)}`);
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) throw new Error(`${params.action}: HTTP ${res.status} ${body?.error ?? ""} ${body?.message ?? ""}`);
  return body;
}

/** All the ways a booking page might print a date, e.g. "Dec 12", "12 Dec", "12/12/2026". */
function dateVariants(s) {
  const d = new Date(`${s}T00:00:00Z`);
  const day = d.getUTCDate();
  const mShort = d.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  const mLong = d.toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  const y = d.getUTCFullYear();
  return [`${mShort} ${day}`, `${day} ${mShort}`, `${mLong} ${day}`, `${day} ${mLong}`, `${mm}/${dd}/${y}`, `${dd}/${mm}/${y}`, s];
}

function findDates(text, start, end) {
  const lower = text.toLowerCase();
  const hit = (s) => dateVariants(s).find((v) => lower.includes(v.toLowerCase()));
  return { start: hit(start) ?? null, end: hit(end) ?? null };
}

function findGuests(text, n) {
  const m = text.match(new RegExp(`\\b${n}\\s+(guest|guests|adult|adults)\\b`, "i"));
  return m ? m[0] : null;
}

function findPrices(text) {
  return [...new Set(text.match(/(AED|د\.إ|USD|\$|€|£)\s?[\d,]+(\.\d{1,2})?|[\d,]+(\.\d{1,2})?\s?(AED|د\.إ)/g) ?? [])].slice(0, 8);
}

async function settle(page) {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2500);
}

async function dismissCookies(page) {
  for (const label of ["Reject", "Decline", "Reject all", "Reject All", "Only necessary"]) {
    const b = page.getByRole("button", { name: label, exact: false }).first();
    if (await b.isVisible().catch(() => false)) {
      await b.click().catch(() => {});
      await page.waitForTimeout(500);
      return;
    }
  }
}

async function inspectBookingPage(page, name, url) {
  await page.goto(url);
  await settle(page);
  await dismissCookies(page);
  const finalUrl = page.url();
  const text = await page.locator("body").innerText().catch(() => "");
  const dates = findDates(text, START, END);
  const guests = findGuests(text, GUESTS);
  const prices = findPrices(text);
  const shot = join(outDir, `${name}.png`);
  await page.screenshot({ path: shot, fullPage: true });
  writeFileSync(join(outDir, `${name}.txt`), text);
  if (text.trim().length < 50) {
    log(`${name}: page did not load`, false, `opened: ${url}\nThe booking site returned an empty page (offline, blocked network or bot protection).\nscreenshot: ${shot}`);
    return { url, finalUrl, dates, guests, prices, ok: false, loaded: false };
  }
  const ok = !!(dates.start && dates.end);
  log(
    `${name}: dates carried over?`,
    ok,
    [
      `opened:   ${url}`,
      `ended on: ${finalUrl}${finalUrl !== url ? "   (redirected)" : ""}`,
      `check-in shown:  ${dates.start ?? "NOT FOUND"}`,
      `check-out shown: ${dates.end ?? "NOT FOUND"}`,
      `guests shown:    ${guests ?? "not found"}`,
      `prices on page:  ${prices.join(", ") || "none found"}`,
      `screenshot:      ${shot}`,
    ].join("\n")
  );
  return { url, finalUrl, dates, guests, prices, ok };
}

// ---------------------------------------------------------------- run

const browser = await chromium.launch({ headless: !HEADED });
const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: "en-GB" });
const page = await context.newPage();

try {
  // 1. Pick a home and open dates from our own API
  const health = await api({ action: "health" });
  log("API health check", health.ok, JSON.stringify(health.checks));

  const { listings } = await api({ action: "listings" });
  if (!listings.length) throw new Error("No listings returned");
  const home = ID ? listings.find((l) => String(l.id) === String(ID)) : listings[0];
  if (!home) throw new Error(`Listing ${ID} not in the list`);
  ID = String(home.id);

  if (!START || !END) {
    const today = iso(new Date());
    const { days } = await api({ action: "calendar", id: ID, start: addDays(today, 2), end: addDays(today, 120) });
    const by = new Map(days.map((d) => [d.date, d]));
    for (const d of days) {
      const nights = Math.max(2, d.minStay || 1);
      let fits = d.available && !d.noArrival;
      for (let i = 0; fits && i < nights; i++) fits = !!by.get(addDays(d.date, i))?.available;
      if (fits) {
        START = d.date;
        END = addDays(d.date, nights);
        break;
      }
    }
    if (!START) throw new Error("No open dates found in the next 4 months");
  }
  log("Test stay", null, `${home.name} (#${ID})\n${START} -> ${END}, ${GUESTS} guests`);

  try {
    const { quote } = await api({ action: "quote", id: ID, start: START, end: END, guests: GUESTS });
    log("Live price from our API", true, `total ${quote.total} ${quote.currency ?? ""}\n` + quote.components.map((c) => `${c.title}: ${c.total}`).join("\n"));
    report.quote = quote;
  } catch (e) {
    log("Live price from our API", false, `${e.message}\n(the property page will show an estimate instead)`);
  }

  // 2. Our property page -> Book now
  const ours = `${SITE}/stays/${ID}?start=${START}&end=${END}&guests=${GUESTS}`;
  await page.goto(ours);
  await settle(page);
  const aside = page.locator('aside[aria-label="Booking"]');
  const panel = (await aside.innerText().catch(() => "")).replace(/\n+/g, " | ");
  await page.screenshot({ path: join(outDir, "1-our-property-page.png"), fullPage: true });
  const book = aside.getByRole("link", { name: "Book now" });
  const href = await book.getAttribute("href").catch(() => null);
  log("Our property page shows the stay", !!href, `price panel: ${panel || "(not found)"}\nBook now link: ${href ?? "MISSING"}`);

  if (href) {
    await book.click();
    await settle(page);
    log("Clicking Book now", page.url().startsWith(BOOKING), `landed on: ${page.url()}`);
  }

  // 3. Both booking-site link styles
  const qs = `start=${START}&end=${END}&numberOfGuests=${GUESTS}`;
  report.listingLink = await inspectBookingPage(page, "2-booking-listing-page", `${BOOKING}/listings/${ID}?${qs}`);
  report.checkoutLink = await inspectBookingPage(page, "3-booking-checkout-direct", `${BOOKING}/checkout/${ID}?${qs}`);

  // 4. Do our prices match the booking site's checkout?
  const total = (text) => {
    const m = (text || "").match(/Total\s*\n?\s*(?:AED|د\.إ)\s*([\d,]+(?:\.\d+)?)/i);
    return m ? Number(m[1].replace(/,/g, "")) : null;
  };
  const checkoutText = await page.locator("body").innerText().catch(() => "");
  const theirs = total(checkoutText);
  const ourTotal = report.quote?.total ?? null;
  if (theirs !== null && ourTotal !== null) {
    const diff = Math.abs(theirs - ourTotal);
    log(
      "Our total matches the checkout total",
      diff < 1,
      `our site: AED ${ourTotal}\ncheckout: AED ${theirs}\n${diff < 1 ? "match" : `difference AED ${diff.toFixed(2)} (${((theirs / ourTotal - 1) * 100).toFixed(2)}%): send this to Claude`}`
    );
    report.priceMatch = { ours: ourTotal, theirs, diff };
  } else {
    log("Our total matches the checkout total", null, `couldn't read both totals (ours: ${ourTotal}, checkout: ${theirs})`);
  }

  // 5. Verdict
  const l = report.listingLink.ok;
  const c = report.checkoutLink.ok && !report.checkoutLink.finalUrl.includes("/listings/");
  const verdict = c
    ? "Direct /checkout link keeps the dates. Book now can skip the property page: tell Claude to switch to it."
    : l
      ? "The property-page link keeps the dates (current setup). Direct /checkout doesn't, so keep it as is."
      : "Neither page showed the dates in text. Check the screenshots: the booking site may show them in a format this script didn't recognise.";
  log("VERDICT", c || l, verdict);
  report.verdict = verdict;
} catch (e) {
  log("Test stopped", false, e.message);
  report.error = e.message;
} finally {
  writeFileSync(join(outDir, "report.json"), JSON.stringify(report, null, 2));
  console.log(`\nReport and screenshots: ${outDir}`);
  await browser.close();
}
