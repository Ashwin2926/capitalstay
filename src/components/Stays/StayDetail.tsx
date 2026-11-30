import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Grid2x2, Lock, MapPin, Star, X } from "lucide-react";
import { useSeo } from "../../hooks/useSeo";
import {
  type CalendarDay,
  type Listing,
  type Quote,
  addDays,
  bookingUrl,
  formatHour,
  formatMoney,
  formatShortDate,
  getCalendar,
  getListing,
  getListingPreview,
  getQuote,
  isValidISO,
  listingPlace,
  listingTitle,
  nightsBetween,
  toISO,
} from "../lib/hostaway";
import AvailabilityCalendar from "./AvailabilityCalendar";
import GuestStepper from "./GuestStepper";
import { ErrorState, Facts } from "./StaysPage";
import FadeImage from "./FadeImage";

const AMENITIES_PREVIEW = 10;

export default function StayDetail() {
  const { id: idParam } = useParams();
  const id = Number(idParam);
  const [params, setParams] = useSearchParams();

  // Paint straight away from the remembered list; full details replace it when they arrive.
  const [listing, setListing] = useState<Listing | null>(() => getListingPreview(id));
  const full = listing?.description !== undefined;
  const [days, setDays] = useState<CalendarDay[] | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [calError, setCalError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const calendarRef = useRef<HTMLDivElement>(null);

  const start = isValidISO(params.get("start")) ? params.get("start") : null;
  const end = start && isValidISO(params.get("end")) && params.get("end")! > start ? params.get("end") : null;
  const guests = Math.max(1, Number(params.get("guests")) || 1);

  const setQuery = useCallback(
    (patch: { start?: string | null; end?: string | null; guests?: number }) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === null || v === undefined || (k === "guests" && v === 1)) next.delete(k);
            else next.set(k, String(v));
          }
          return next;
        },
        { replace: true }
      );
    },
    [setParams]
  );

  const badId = !Number.isInteger(id) || id <= 0;

  useEffect(() => {
    if (badId) return;
    let alive = true;
    const today = toISO(new Date());
    getListing(id)
      .then((l) => alive && setListing(l))
      .catch((e: Error & { code?: string }) => alive && setError({ code: e.code ?? "unknown", message: e.message }));
    getCalendar(id, today, addDays(today, 365))
      .then((d) => alive && setDays(d))
      .catch(() => alive && setCalError(true));
    return () => {
      alive = false;
    };
  }, [id, badId, attempt]);

  // Drop dates from the URL that aren't bookable any more.
  useEffect(() => {
    if (!days || !start) return;
    const byDate = new Map(days.map((d) => [d.date, d]));
    const ok = (() => {
      const first = byDate.get(start);
      if (!first?.available || first.noArrival) return false;
      if (!end) return true;
      for (let s = start; s < end; s = addDays(s, 1)) if (!byDate.get(s)?.available) return false;
      return nightsBetween(start, end) >= (first.minStay || 1);
    })();
    if (!ok) setQuery({ start: null, end: null });
  }, [days, start, end, setQuery]);

  // Clamp guests to the home's capacity.
  useEffect(() => {
    if (listing?.guests && guests > listing.guests) setQuery({ guests: listing.guests });
  }, [listing, guests, setQuery]);

  useSeo({
    title: listing ? `${listingTitle(listing.name)}${listing.city ? `, ${listing.city}` : ""}` : "Holiday Home",
    description: listing?.description?.slice(0, 155) ?? "Check live availability and book this Capital Stay holiday home.",
    image: listing?.thumbnail ?? undefined,
  });

  const quoteState = useQuote(id, start, end, guests);
  const estimate = useMemo(() => {
    if (!days || !start || !end) return null;
    const byDate = new Map(days.map((d) => [d.date, d]));
    let sum = 0;
    for (let s = start; s < end; s = addDays(s, 1)) {
      const p = byDate.get(s)?.price;
      if (!p) return null;
      sum += p;
    }
    return sum;
  }, [days, start, end]);

  const scrollToCalendar = () => calendarRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  if (error || badId) {
    return (
      <div className="bg-gray-50 px-4 pb-20 pt-24 md:pt-32">
        <ErrorState
          title={badId || error?.code === "not_found" ? "We couldn't find that home" : undefined}
          message={badId || error?.code === "not_found" ? "It may have been removed or the link is incomplete. Browse our other homes below." : error!.message}
          onRetry={badId || error?.code === "not_found" ? undefined : () => {
            setError(null);
            setCalError(false);
            setAttempt((a) => a + 1);
          }}
        />
        <p className="mt-6 text-center">
          <Link to="/stays" className="text-sm font-semibold text-gray-900 underline underline-offset-4">
            See all homes
          </Link>
        </p>
      </div>
    );
  }

  if (!listing) return <DetailSkeleton />;

  const currency = listing.currency;
  const place = listingPlace(listing);
  const maxGuests = listing.guests ?? 16;
  const bookHref = bookingUrl(listing.id, start, end, guests);
  const nights = start && end ? nightsBetween(start, end) : 0;

  return (
    <div className="bg-white pb-28 lg:pb-20">
      <VacationRentalSchema listing={listing} />
      <div className="container mx-auto max-w-6xl px-4 pt-20 md:pt-24">
        <Link
          to={`/stays${guests > 1 || start ? `?${new URLSearchParams({ ...(start && end ? { start, end } : {}), ...(guests > 1 ? { guests: String(guests) } : {}) })}` : ""}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900 no-underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> All homes
        </Link>

        <header className="mt-3 mb-5">
          <h1 className="font-display text-3xl font-semibold leading-tight text-gray-900 md:text-4xl">{listingTitle(listing.name)}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600">
            {place && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-4 w-4" aria-hidden /> {place}
              </span>
            )}
            {listing.rating ? (
              <span className="inline-flex items-center gap-1">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden />
                {(listing.rating > 5 ? listing.rating / 2 : listing.rating).toFixed(1)}
              </span>
            ) : null}
          </div>
        </header>

        <Gallery images={listing.images.length ? listing.images : listing.thumbnail ? [{ url: listing.thumbnail, caption: null }] : []} name={listing.name} />

        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-14">
          <div className="min-w-0">
            <Facts listing={listing} className="border-b border-gray-200 pb-6 text-base" />

            {listing.description ? (
              <Description text={listing.description} />
            ) : !full ? (
              <div className="space-y-3 py-8" aria-busy="true" aria-label="Loading description">
                <div className="h-6 w-48 animate-pulse rounded bg-gray-200" />
                {[92, 86, 90, 60].map((w) => (
                  <div key={w} className="h-4 animate-pulse rounded bg-gray-100" style={{ width: `${w}%` }} />
                ))}
              </div>
            ) : null}

            {listing.amenities.length > 0 && <Amenities items={listing.amenities} />}

            <section ref={calendarRef} className="scroll-mt-24 border-t border-gray-200 py-8" aria-labelledby="availability-heading">
              <h2 id="availability-heading" className="mb-4 font-display text-2xl font-semibold text-gray-900">
                Availability
              </h2>
              {calError ? (
                <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
                  We couldn't load the calendar. You can still{" "}
                  <a href={bookHref} className="font-semibold underline">
                    check dates on our booking site
                  </a>
                  .
                </p>
              ) : !days ? (
                <div className="h-80 animate-pulse rounded-2xl bg-gray-100" aria-busy="true" aria-label="Loading calendar" />
              ) : (
                <AvailabilityCalendar
                  days={days}
                  start={start}
                  end={end}
                  currency={currency}
                  defaultMinStay={listing.minNights}
                  onChange={(s, e) => setQuery({ start: s, end: e })}
                />
              )}
            </section>

            {(listing.checkInFrom != null || listing.checkOutBy != null || listing.houseRules) && (
              <section className="border-t border-gray-200 py-8" aria-labelledby="rules-heading">
                <h2 id="rules-heading" className="mb-4 font-display text-2xl font-semibold text-gray-900">
                  Good to know
                </h2>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {listing.checkInFrom != null && (
                    <li className="flex items-center gap-3 text-gray-800">
                      <Clock className="h-5 w-5 text-gray-400" aria-hidden /> Check-in from {formatHour(listing.checkInFrom)}
                    </li>
                  )}
                  {listing.checkOutBy != null && (
                    <li className="flex items-center gap-3 text-gray-800">
                      <Clock className="h-5 w-5 text-gray-400" aria-hidden /> Check-out by {formatHour(listing.checkOutBy)}
                    </li>
                  )}
                </ul>
                {listing.houseRules && <p className="mt-4 whitespace-pre-line text-gray-700">{listing.houseRules}</p>}
              </section>
            )}
          </div>

          {/* Booking panel */}
          <aside className="lg:sticky lg:top-24 lg:self-start" aria-label="Booking">
            <div className="rounded-2xl bg-white p-5 shadow-xl ring-1 ring-gray-200">
              <PriceHeadline state={quoteState} estimate={estimate} nightly={listing.price} currency={currency} nights={nights} />

              <div className="mt-4 grid grid-cols-2 overflow-hidden rounded-xl border border-gray-300">
                <DateBox label="Check-in" value={start} onClick={scrollToCalendar} />
                <DateBox label="Check-out" value={end} onClick={scrollToCalendar} className="border-l border-gray-300" />
              </div>

              <div className="mt-3 flex items-center justify-between rounded-xl border border-gray-300 px-3 py-2">
                <div>
                  <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-gray-500">Guests</p>
                  <p className="text-xs text-gray-500">Up to {maxGuests}</p>
                </div>
                <GuestStepper value={Math.min(guests, maxGuests)} max={maxGuests} onChange={(g) => setQuery({ guests: g })} />
              </div>

              <PriceBreakdown state={quoteState} estimate={estimate} currency={currency} nights={nights} />

              {start && end ? (
                <a
                  href={bookHref}
                  className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-slate-900 text-base font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 no-underline"
                >
                  Book now
                </a>
              ) : (
                <button
                  type="button"
                  onClick={scrollToCalendar}
                  className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-base font-semibold text-white hover:bg-slate-800"
                >
                  <CalendarDays className="h-5 w-5" aria-hidden /> Choose dates
                </button>
              )}
              <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-gray-500">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                Next you'll add your details and pay securely on booking.capitalstayuae.com. You won't be charged until you confirm.
              </p>
            </div>
          </aside>
        </div>
      </div>

      {/* Phone booking bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="min-w-0">
            {start && end ? (
              <>
                <p className="truncate text-base font-semibold text-gray-900">
                  {quoteState.quote
                    ? formatMoney(quoteState.quote.total, quoteState.quote.currency ?? currency)
                    : quoteState.loading
                      ? "Getting total…"
                      : estimate
                        ? `≈ ${formatMoney(estimate, currency)}`
                        : "Total at checkout"}
                </p>
                <p className="text-xs text-gray-600">
                  {formatShortDate(start)} – {formatShortDate(end)} · {nights} {nights === 1 ? "night" : "nights"}
                </p>
              </>
            ) : (
              <>
                <p className="text-base font-semibold text-gray-900">{listing.price ? `From ${formatMoney(listing.price, currency)}` : "Check prices"}</p>
                <p className="text-xs text-gray-600">per night · add dates for total</p>
              </>
            )}
          </div>
          {start && end ? (
            <a href={bookHref} className="inline-flex h-11 shrink-0 items-center rounded-xl bg-slate-900 px-6 text-sm font-semibold text-white no-underline">
              Book now
            </a>
          ) : (
            <button type="button" onClick={scrollToCalendar} className="inline-flex h-11 shrink-0 items-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white">
              Choose dates
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- quote

type QuoteState = { quote: Quote | null; loading: boolean; failed: boolean };

function useQuote(id: number, start: string | null, end: string | null, guests: number): QuoteState {
  const key = start && end ? `${id}:${start}:${end}:${guests}` : null;
  const [result, setResult] = useState<{ key: string; quote: Quote | null } | null>(null);

  useEffect(() => {
    if (!key || !start || !end) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      getQuote(id, start, end, guests, ctrl.signal)
        .then((quote) => setResult({ key, quote }))
        .catch((e: Error) => {
          if (e.name !== "AbortError") setResult({ key, quote: null });
        });
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [key, id, start, end, guests]);

  if (!key) return { quote: null, loading: false, failed: false };
  if (result?.key !== key) return { quote: null, loading: true, failed: false };
  return { quote: result.quote, loading: false, failed: !result.quote };
}

function PriceHeadline({ state, estimate, nightly, currency, nights }: { state: QuoteState; estimate: number | null; nightly: number | null; currency: string; nights: number }) {
  if (nights && state.loading) {
    return (
      <div className="flex h-8 items-center gap-2" aria-busy="true" aria-label="Getting your total">
        <div className="h-7 w-32 animate-pulse rounded-lg bg-gray-200" />
        <div className="h-4 w-24 animate-pulse rounded bg-gray-100" />
      </div>
    );
  }
  if (nights && state.quote) {
    return (
      <p className="text-gray-700">
        <span className="text-2xl font-semibold text-gray-900">{formatMoney(state.quote.total, state.quote.currency ?? currency)}</span>{" "}
        <span className="text-sm">total for {nights} {nights === 1 ? "night" : "nights"}</span>
      </p>
    );
  }
  if (nights && estimate) {
    return (
      <p className="text-gray-700">
        <span className="text-2xl font-semibold text-gray-900">≈ {formatMoney(estimate, currency)}</span>{" "}
        <span className="text-sm">for {nights} {nights === 1 ? "night" : "nights"}, before fees</span>
      </p>
    );
  }
  return (
    <p className="text-gray-700">
      {nightly ? (
        <>
          <span className="text-sm">From </span>
          <span className="text-2xl font-semibold text-gray-900">{formatMoney(nightly, currency)}</span> <span className="text-sm">/ night</span>
        </>
      ) : (
        <span className="text-lg font-semibold text-gray-900">Add dates for prices</span>
      )}
    </p>
  );
}

function PriceBreakdown({ state, estimate, currency, nights }: { state: QuoteState; estimate: number | null; currency: string; nights: number }) {
  if (!nights) return null;
  if (state.loading) {
    return (
      <div className="mt-4 space-y-2" aria-busy="true" aria-label="Getting price">
        <div className="h-4 w-full animate-pulse rounded bg-gray-100" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-gray-100" />
      </div>
    );
  }
  if (state.quote) {
    const cur = state.quote.currency ?? currency;
    return (
      <dl className="mt-4 space-y-2 text-sm">
        {state.quote.components.map((c) => (
          <div key={c.title} className="flex justify-between gap-3 text-gray-700">
            <dt>{c.title}</dt>
            <dd className="tabular-nums">{formatMoney(c.total, cur)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-gray-200 pt-2 font-semibold text-gray-900">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatMoney(state.quote.total, cur)}</dd>
        </div>
      </dl>
    );
  }
  return (
    <p className="mt-4 rounded-lg bg-gray-50 p-3 text-xs leading-relaxed text-gray-600">
      {estimate
        ? `About ${formatMoney(estimate, currency)} for ${nights} ${nights === 1 ? "night" : "nights"} before fees. You'll see the exact total, including any cleaning fee and taxes, before you pay.`
        : "You'll see the exact total before you pay."}
    </p>
  );
}

// ---------------------------------------------------------------- pieces

function DateBox({ label, value, onClick, className = "" }: { label: string; value: string | null; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={`px-3 py-2 text-left hover:bg-gray-50 ${className}`}>
      <span className="block text-[0.65rem] font-semibold uppercase tracking-wide text-gray-500">{label}</span>
      <span className={`block text-sm ${value ? "font-medium text-gray-900" : "text-gray-400"}`}>
        {value ? new Date(`${value}T00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "Add date"}
      </span>
    </button>
  );
}

function Description({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 600;
  return (
    <section className="py-8" aria-labelledby="about-heading">
      <h2 id="about-heading" className="mb-3 font-display text-2xl font-semibold text-gray-900">
        About this home
      </h2>
      <div className={`relative whitespace-pre-line leading-relaxed text-gray-700 ${long && !open ? "max-h-56 overflow-hidden" : ""}`}>
        {text}
        {long && !open && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-white" />}
      </div>
      {long && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-3 text-sm font-semibold text-gray-900 underline underline-offset-4">
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </section>
  );
}

function Amenities({ items }: { items: string[] }) {
  const [open, setOpen] = useState(false);
  const shown = open ? items : items.slice(0, AMENITIES_PREVIEW);
  return (
    <section className="border-t border-gray-200 py-8" aria-labelledby="amenities-heading">
      <h2 id="amenities-heading" className="mb-4 font-display text-2xl font-semibold text-gray-900">
        What this place offers
      </h2>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm text-gray-800 sm:text-base">
        {shown.map((a) => (
          <li key={a} className="flex items-start gap-2.5">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
            {a}
          </li>
        ))}
      </ul>
      {items.length > AMENITIES_PREVIEW && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-5 inline-flex h-10 items-center rounded-xl border border-gray-900 px-4 text-sm font-semibold text-gray-900 hover:bg-gray-50">
          {open ? "Show fewer" : `Show all ${items.length} amenities`}
        </button>
      )}
    </section>
  );
}

function Gallery({ images, name }: { images: { url: string; caption: string | null }[]; name: string }) {
  const [viewer, setViewer] = useState<number | null>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const [railIndex, setRailIndex] = useState(0);

  if (!images.length) return <div className="aspect-[16/9] rounded-2xl bg-gray-100" />;

  const alt = (i: number) => images[i].caption ?? `${name}, photo ${i + 1}`;

  return (
    <>
      {/* Phones: swipeable rail */}
      <div className="relative -mx-4 md:hidden">
        <div
          ref={railRef}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
          onScroll={(e) => {
            const el = e.currentTarget;
            setRailIndex(Math.round(el.scrollLeft / el.clientWidth));
          }}
        >
          {images.map((img, i) => (
            <button key={img.url} type="button" onClick={() => setViewer(i)} className="w-full shrink-0 snap-center" aria-label={`Open photo ${i + 1} of ${images.length}`}>
              <FadeImage src={img.url} alt={alt(i)} loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} className="aspect-[4/3] w-full bg-gray-100 object-cover" />
            </button>
          ))}
        </div>
        <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white tabular-nums">
          {railIndex + 1} / {images.length}
        </span>
      </div>

      {/* Tablet and up: mosaic */}
      <div className="relative hidden gap-2 overflow-hidden rounded-2xl md:grid md:h-[26rem] md:grid-cols-4 md:grid-rows-2 lg:h-[30rem]">
        {images.slice(0, 5).map((img, i) => (
          <button
            key={img.url}
            type="button"
            onClick={() => setViewer(i)}
            className={`group relative overflow-hidden bg-gray-100 ${i === 0 ? "col-span-2 row-span-2" : ""} ${images.length < 5 && i === 0 ? "col-span-4" : ""}`}
            aria-label={`Open photo ${i + 1} of ${images.length}`}
          >
            <FadeImage src={img.url} alt={alt(i)} loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} className="h-full w-full object-cover group-hover:brightness-90" />
          </button>
        ))}
        {images.length > 1 && (
          <button
            type="button"
            onClick={() => setViewer(0)}
            className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-sm font-semibold text-gray-900 shadow-md ring-1 ring-gray-900/10 hover:bg-gray-50"
          >
            <Grid2x2 className="h-4 w-4" aria-hidden /> Show all {images.length} photos
          </button>
        )}
      </div>

      {viewer !== null && <Lightbox images={images} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)} alt={alt} />}
    </>
  );
}

function Lightbox({
  images,
  index,
  onIndex,
  onClose,
  alt,
}: {
  images: { url: string }[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  alt: (i: number) => string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const prev = useCallback(() => onIndex((index - 1 + images.length) % images.length), [index, images.length, onIndex]);
  const next = useCallback(() => onIndex((index + 1) % images.length), [index, images.length, onIndex]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, prev, next]);

  const arrow = "absolute top-1/2 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      className="fixed inset-0 z-[10001] flex flex-col bg-black/95"
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 50) (dx > 0 ? prev : next)();
        touchX.current = null;
      }}
    >
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <span className="text-sm tabular-nums">
          {index + 1} / {images.length}
        </span>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close photos" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
          <X className="h-6 w-6" aria-hidden />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-6">
        <img src={images[index].url} alt={alt(index)} className="max-h-full max-w-full rounded-lg object-contain" />
        {images.length > 1 && (
          <>
            <button type="button" onClick={prev} aria-label="Previous photo" className={`${arrow} left-3 hidden sm:grid`}>
              <ChevronLeft className="h-6 w-6" aria-hidden />
            </button>
            <button type="button" onClick={next} aria-label="Next photo" className={`${arrow} right-3 hidden sm:grid`}>
              <ChevronRight className="h-6 w-6" aria-hidden />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="container mx-auto max-w-6xl px-4 pb-20 pt-20 md:pt-24" aria-busy="true" aria-label="Loading home">
      <div className="h-4 w-24 animate-pulse rounded bg-gray-100" />
      <div className="mt-4 h-9 w-2/3 animate-pulse rounded bg-gray-200" />
      <div className="mt-3 h-4 w-1/3 animate-pulse rounded bg-gray-100" />
      <div className="mt-6 aspect-[4/3] animate-pulse rounded-2xl bg-gray-200 md:aspect-[21/9]" />
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-4 animate-pulse rounded bg-gray-100" style={{ width: `${90 - i * 8}%` }} />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-gray-100" />
      </div>
    </div>
  );
}

function VacationRentalSchema({ listing: l }: { listing: Listing }) {
  return (
    <script type="application/ld+json">
      {JSON.stringify({
        "@context": "https://schema.org",
        "@type": "VacationRental",
        name: l.name,
        identifier: String(l.id),
        image: l.images.slice(0, 8).map((i) => i.url),
        address: { "@type": "PostalAddress", addressLocality: l.city ?? undefined, addressCountry: "AE" },
        containsPlace: {
          "@type": "Accommodation",
          occupancy: l.guests ? { "@type": "QuantitativeValue", value: l.guests } : undefined,
          numberOfBedrooms: l.bedrooms ?? undefined,
          numberOfBathroomsTotal: l.bathrooms ?? undefined,
          amenityFeature: l.amenities.map((a) => ({ "@type": "LocationFeatureSpecification", name: a, value: true })),
        },
      })}
    </script>
  );
}
