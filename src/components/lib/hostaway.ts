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

export const getListings = () =>
  cached("listings", () => call<{ listings: Listing[] }>({ action: "listings" }).then((r) => r.listings));

export const getListing = (id: number) =>
  cached(`listing:${id}`, () => call<{ listing: Listing }>({ action: "listing", id }).then((r) => r.listing));

export const getCalendar = (id: number, start: string, end: string) =>
  cached(`cal:${id}:${start}:${end}`, () =>
    call<{ days: CalendarDay[] }>({ action: "calendar", id, start, end }).then((r) => r.days)
  );

export const getQuote = (id: number, start: string, end: string, guests: number, signal?: AbortSignal) =>
  call<{ quote: Quote }>({ action: "quote", id, start, end, guests }, signal).then((r) => r.quote);

/** Hostaway booking-engine page for this listing, pre-filled with dates and guests. */
export function bookingUrl(id: number, start?: string | null, end?: string | null, guests?: number) {
  const qs = new URLSearchParams();
  if (start && end) {
    qs.set("start", start);
    qs.set("end", end);
  }
  if (guests) qs.set("numberOfGuests", String(guests));
  const q = qs.toString();
  return `${BOOKING_SITE}/listings/${id}${q ? `?${q}` : ""}`;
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
