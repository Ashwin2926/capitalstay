// Client for the server-side Hostaway proxy (public/api/hostaway.php).
// The API key never reaches the browser; these calls only see shaped, public data.

const API = "/api/hostaway.php";
export const BOOKING_SITE = "https://booking.capitalstayuae.com";

export type ListingImage = { url: string; caption: string | null };

export type Listing = {
  id: number;
  name: string;
  city: string | null;
  area: string | null;
  thumbnail: string | null;
  guests: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  beds: number | null;
  price: number | null;
  currency: string;
  rating: number | null;
  minNights: number | null;
  roomType: string | null;
  amenities: string[];
  images: ListingImage[];
  // Only on the single-listing call
  description?: string | null;
  houseRules?: string | null;
  checkInFrom?: number | null;
  checkOutBy?: number | null;
  maxNights?: number | null;
};

export type CalendarDay = {
  date: string;
  available: boolean;
  price: number | null;
  minStay: number | null;
  noArrival: boolean;
  noDeparture: boolean;
};

export type Quote = {
  total: number;
  currency: string | null;
  components: { title: string; total: number }[];
};

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

async function call<T>(params: Record<string, string | number>, signal?: AbortSignal): Promise<T> {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  let res: Response;
  try {
    res = await fetch(`${API}?${qs}`, { signal, headers: { Accept: "application/json" } });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError("network", "Couldn't reach the booking system. Check your connection and try again.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) {
    throw new ApiError(body?.error ?? "unknown", body?.message ?? "Something went wrong. Please try again.");
  }
  return body as T;
}

// Small in-memory cache so moving between the list and a property doesn't refetch.
const memo = new Map<string, Promise<unknown>>();
function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!memo.has(key)) {
    const p = fn().catch((e) => {
      memo.delete(key);
      throw e;
    });
    memo.set(key, p);
  }
  return memo.get(key) as Promise<T>;
}

// Last good list is kept on the visitor's device so returning visitors see homes instantly
// while a fresh copy loads in the background.
const LS_KEY = "cs_stays_v2"; // bump with the proxy's CACHE_VERSION
const LS_MAX_AGE = 7 * 86400000;

export function getCachedListings(): Listing[] | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const { t, data } = JSON.parse(raw);
    return Date.now() - t < LS_MAX_AGE && Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

export const getListings = () =>
  cached("listings", () =>
    call<{ listings: Listing[] }>({ action: "listings" }).then((r) => {
      try {
        localStorage.setItem(LS_KEY, JSON.stringify({ t: Date.now(), data: r.listings }));
      } catch {
        /* storage full or blocked: fine, just no instant cache */
      }
      return r.listings;
    })
  );

export const getListing = (id: number) =>
  cached(`listing:${id}`, () => call<{ listing: Listing }>({ action: "listing", id }).then((r) => r.listing));

/** Summary from the list (name, photos, facts) to paint a property page before its details arrive. */
export const getListingPreview = (id: number) => getCachedListings()?.find((l) => l.id === id) ?? null;

export const getCalendar = (id: number, start: string, end: string) =>
  cached(`cal:${id}:${start}:${end}`, () =>
    call<{ days: CalendarDay[] }>({ action: "calendar", id, start, end }).then((r) => r.days)
  );

export const getQuote = (id: number, start: string, end: string, guests: number, signal?: AbortSignal) =>
  call<{ quote: Quote }>({ action: "quote", id, start, end, guests }, signal).then((r) => r.quote);

// ---------------------------------------------------------------- prefetch

const loadStaysPage = () => import("../Stays/StaysPage");
const loadStayDetail = () => import("../Stays/StayDetail");

/** Warm the Book a Stay page (code + data), e.g. on menu hover or when the browser is idle. */
export function prefetchStays() {
  loadStaysPage().catch(() => {});
  getListings().catch(() => {});
}

/** Warm a property page (code, details and calendar), e.g. when a finger or cursor reaches its card. */
export function prefetchStay(id: number) {
  loadStayDetail().catch(() => {});
  getListing(id).catch(() => {});
  const today = toISO(new Date());
  getCalendar(id, today, addDays(today, 365)).catch(() => {});
}

/**
 * Hostaway checkout for this listing, pre-filled with dates and guests (verified 30 Nov 2026:
 * /checkout/{id}?start&end&numberOfGuests opens "Finalize your booking" with them). Without dates
 * it falls back to the listing page so the guest can pick them there.
 */
export function bookingUrl(id: number, start?: string | null, end?: string | null, guests?: number) {
  if (!start || !end) return `${BOOKING_SITE}/listings/${id}`;
  const qs = new URLSearchParams({ start, end, numberOfGuests: String(guests || 1) });
  return `${BOOKING_SITE}/checkout/${id}?${qs}`;
}

// ---------------------------------------------------------------- date helpers (local, YYYY-MM-DD)

export const toISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const fromISO = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (s: string, n: number) => {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

export const nightsBetween = (a: string, b: string) =>
  Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000);

export const isValidISO = (s: string | null): s is string =>
  !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(fromISO(s)) === s;

export function formatMoney(amount: number, currency = "AED") {
  try {
    return new Intl.NumberFormat("en-AE", {
      style: "currency",
      currency,
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString()}`;
  }
}

export const formatShortDate = (s: string) =>
  fromISO(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export const formatHour = (h: number) => {
  const suffix = h >= 12 && h < 24 ? "pm" : "am";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}${suffix}`;
};

export const listingPlace = (l: Pick<Listing, "city" | "area">) =>
  [l.city, l.area && l.area !== l.city ? l.area : null].filter(Boolean).join(", ");

/** Display name without the repeated brand prefix: "Capital Stay | 2 Bed Apt | The Address" -> "2 Bed Apt · The Address". */
export function listingTitle(name: string) {
  const cleaned = name
    .replace(/^\s*capital\s*stay\s*[|\-–—:·]\s*/i, "")
    .split(/\s*\|\s*/)
    .filter(Boolean)
    .join(" · ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned || name;
}
