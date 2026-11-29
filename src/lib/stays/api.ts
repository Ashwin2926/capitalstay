// Client for the Hostaway proxy at /api/hostaway.php (see public/api/hostaway.php).
// The browser never talks to Hostaway directly and never sees the API key.

export interface StayImage {
  url: string;
  caption: string;
}

export interface StaySummary {
  id: number;
  name: string;
  city: string;
  area: string;
  bedrooms: number;
  bathrooms: number;
  beds: number;
  guests: number;
  basePrice: number | null;
  currency: string;
  rating: number | null;
  images: StayImage[];
  imageCount: number;
  amenities: string[];
}

export interface StayDetail extends StaySummary {
  description: string;
  houseRules: string;
  roomType: string;
  lat: number | null;
  lng: number | null;
  minNights: number;
  maxNights: number;
  checkInFrom: number | null;
  checkInUntil: number | null;
  checkOut: number | null;
  cleaningFee: number | null;
  cancellationPolicy: string;
}

export interface CalendarDay {
  date: string;
  available: boolean;
  price: number | null;
  minStay: number | null;
  closedOnArrival: boolean;
  closedOnDeparture: boolean;
}

export interface Quote {
  total: number | null;
  currency: string;
  lines: { label: string; type: string; amount: number }[];
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const ENDPOINT = "/api/hostaway.php";
const memory = new Map<string, { at: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

async function get<T>(params: Record<string, string | number | undefined>, ttlMs: number, signal?: AbortSignal): Promise<T> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  const url = `${ENDPOINT}?${qs}`;

  const hit = memory.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data as T;

  let pending = inflight.get(url) as Promise<T> | undefined;
  if (!pending) {
    pending = fetch(url, { headers: { Accept: "application/json" } })
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new ApiError(res.status, body?.error || "Something went wrong. Please try again.");
        memory.set(url, { at: Date.now(), data: body });
        return body as T;
      })
      .finally(() => inflight.delete(url));
    inflight.set(url, pending);
  }

  if (!signal) return pending;
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    pending!.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

const MIN = 60_000;

export const staysApi = {
  listings: (q: { start?: string; end?: string; guests?: number } = {}, signal?: AbortSignal) =>
    get<{ listings: StaySummary[] }>({ action: "listings", ...q }, 5 * MIN, signal).then((r) => r.listings),

  listing: (id: number, signal?: AbortSignal) =>
    get<{ listing: StayDetail }>({ action: "listing", id }, 5 * MIN, signal).then((r) => r.listing),

  calendar: (id: number, start: string, end: string, signal?: AbortSignal) =>
    get<{ days: CalendarDay[] }>({ action: "calendar", id, start, end }, 2 * MIN, signal).then((r) => r.days),

  quote: (id: number, start: string, end: string, guests: number, signal?: AbortSignal) =>
    get<{ quote: Quote }>({ action: "quote", id, start, end, guests }, 2 * MIN, signal).then((r) => r.quote),

  prices: (signal?: AbortSignal) =>
    get<{ prices: Record<string, number>; currency: string }>({ action: "prices" }, 30 * MIN, signal),
};

/** Hostaway checkout on booking.capitalstayuae.com, pre-filled. Payment happens there. */
export const checkoutUrl = (id: number, start: string, end: string, guests: number) =>
  `https://booking.capitalstayuae.com/checkout/${id}?${new URLSearchParams({ start, end, numberOfGuests: String(guests) })}`;
