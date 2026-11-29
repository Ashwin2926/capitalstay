import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import {
  BedDouble, Bath, Users, MapPin, Minus, Plus, Clock, ShieldCheck, Sparkles, MessageCircle, CalendarDays,
  ChevronRight, Check, X, Wifi, Waves, Car, Snowflake, Tv, Dumbbell, WashingMachine, CookingPot, RefreshCw,
} from "lucide-react";
import { useSeo } from "../../hooks/useSeo";
import { checkoutUrl, staysApi, type StayDetail } from "../../lib/stays/api";
import { areaLabel, areaOf, bedroomsLabel, displayName, formatMoney, hourLabel, matchesDestination, slugify, stayPath } from "../../lib/stays/areas";
import { addDays, formatLong, formatRange, isValidISO, nightsBetween, todayISO } from "../../lib/stays/dates";
import { useAsync } from "../../lib/stays/useAsync";
import { track } from "../../lib/stays/analytics";
import Gallery from "./Gallery";
import AvailabilityCalendar from "./AvailabilityCalendar";
import { stayProblem } from "../../lib/stays/availability";
import StayCard, { StayCardSkeleton } from "./StayCard";
import NotFound from "../NotFound";

const WA_NUMBER = "971547047913";

const amenityIcon = (name: string) => {
  const n = name.toLowerCase();
  if (/wifi|internet/.test(n)) return Wifi;
  if (/pool|beach|sea/.test(n)) return Waves;
  if (/parking|car/.test(n)) return Car;
  if (/air ?cond|a\/c/.test(n)) return Snowflake;
  if (/tv|cable|netflix/.test(n)) return Tv;
  if (/gym|fitness/.test(n)) return Dumbbell;
  if (/wash|dryer|laundry/.test(n)) return WashingMachine;
  if (/kitchen|oven|stove|microwave|coffee/.test(n)) return CookingPot;
  return Check;
};

// Shown first when present, because guests ask about them most.
const AMENITY_PRIORITY = ["wireless", "internet", "wifi", "swimming pool", "pool", "air conditioning", "kitchen", "free parking", "parking", "gym", "washing machine", "tv", "balcony", "beach"];

export default function StayDetailPage() {
  const { id: idParam, slug } = useParams();
  const id = Number(idParam);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [retry, setRetry] = useState(0);
  const calendarRef = useRef<HTMLElement>(null);
  const [isWide, setIsWide] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches);
  const [amenitiesOpen, setAmenitiesOpen] = useState(false);
  const [descOpen, setDescOpen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setIsWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const valid = Number.isInteger(id) && id > 0;
  const listing = useAsync(valid ? `listing-${id}-${retry}` : null, (signal) => staysApi.listing(id, signal));
  const calStart = todayISO();
  const calEnd = addDays(calStart, 365);
  const calendar = useAsync(valid ? `cal-${id}-${calStart}-${retry}` : null, (signal) => staysApi.calendar(id, calStart, calEnd, signal));
  const others = useAsync("listings-all", (signal) => staysApi.listings({}, signal));
  const prices = useAsync("prices", (signal) => staysApi.prices(signal).then((r) => r.prices));

  const stay: StayDetail | undefined = listing.data;
  const name = stay ? displayName(stay.name) : "";

  // --- Dates and guests from the URL ---
  const start = isValidISO(params.get("start")) && params.get("start")! >= calStart ? params.get("start")! : "";
  const endRaw = isValidISO(params.get("end")) ? params.get("end")! : "";
  const end = start && endRaw > start ? endRaw : "";
  const maxGuests = stay?.guests || 16;
  const guests = Math.min(maxGuests, Math.max(1, Number(params.get("guests")) || 1));

  const setStay = (s: string, e: string) => {
    const next = new URLSearchParams(params);
    if (s) next.set("start", s);
    else next.delete("start");
    if (e) next.set("end", e);
    else next.delete("end");
    setParams(next, { replace: true });
    if (s && e) track("select_dates", { item_id: id, start_date: s, end_date: e, nights: nightsBetween(s, e) });
  };
  const setGuests = (n: number) => {
    const next = new URLSearchParams(params);
    if (n > 1) next.set("guests", String(n));
    else next.delete("guests");
    setParams(next, { replace: true });
  };

  const byDate = useMemo(() => new Map((calendar.data ?? []).map((d) => [d.date, d])), [calendar.data]);
  const problem = stay && start && end && calendar.data ? stayProblem(byDate, start, end, stay.minNights, stay.maxNights) : null;
  const canQuote = !!(stay && start && end && calendar.data && !problem);
  const quote = useAsync(canQuote ? `quote-${id}-${start}-${end}-${guests}` : null, (signal) => staysApi.quote(id, start, end, guests, signal));

  const nightlyFrom = useMemo(() => {
    const ps = (calendar.data ?? []).filter((d) => d.available && d.price).map((d) => d.price as number);
    return ps.length ? Math.min(...ps) : prices.data?.[String(id)];
  }, [calendar.data, prices.data, id]);

  // Canonical slug in the address bar
  useEffect(() => {
    if (stay && slug !== slugify(name)) navigate(`${stayPath(stay)}${window.location.search}`, { replace: true });
  }, [stay, slug, name, navigate]);

  useEffect(() => {
    if (stay) track("view_item", { item_id: stay.id, item_name: name, item_category: areaLabel(stay) });
  }, [stay, name]);

  useSeo({
    title: stay ? `${name} · ${areaLabel(stay)}` : "Holiday home",
    description: stay
      ? `${bedroomsLabel(stay.bedrooms)} holiday home in ${areaLabel(stay)} for up to ${stay.guests} guests. ${stay.description.slice(0, 120)}`.trim()
      : "Capital Stay holiday home in the UAE.",
    image: stay?.images[0]?.url,
  });

  if (!valid || listing.error && (listing.error as { status?: number }).status === 404) return <NotFound />;

  if (listing.status === "error" && !stay) {
    return (
      <div className="mx-auto max-w-lg px-4 pb-24 pt-36 text-center">
        <h1 className="font-display text-3xl font-medium text-slate-900">We couldn't load this home</h1>
        <p className="mt-2 text-slate-600">Please try again in a moment, or message us and we'll help you book.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" onClick={() => setRetry((r) => r + 1)} className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white">
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
          </button>
          <Link to="/stays" className="rounded-full border border-slate-300 px-6 py-3 text-sm font-semibold text-slate-800">All stays</Link>
        </div>
      </div>
    );
  }

  if (!stay) return <DetailSkeleton />;

  const nights = start && end ? nightsBetween(start, end) : 0;
  const area = areaOf(stay);
  const amenities = [...stay.amenities].sort((a, b) => rank(a) - rank(b));
  const similar = (others.data ?? [])
    .filter((s) => s.id !== stay.id)
    .sort((a, b) => Number(matchesDestination(b, area?.slug ?? "")) - Number(matchesDestination(a, area?.slug ?? "")) || Number(b.city === stay.city) - Number(a.city === stay.city))
    .slice(0, 3);
  const carry = new URLSearchParams();
  if (start && end) { carry.set("start", start); carry.set("end", end); }
  if (guests > 1) carry.set("guests", String(guests));
  const carryQs = carry.toString() ? `?${carry}` : "";
  const waText = `Hi Capital Stay, I'm interested in "${name}"${start && end ? ` for ${formatRange(start, end)}` : ""}${guests > 1 ? `, ${guests} guests` : ""}.`;
  const waHref = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(waText)}`;
  const reserveHref = canQuote ? checkoutUrl(stay.id, start, end, guests) : "";
  const total = quote.data?.total ?? null;

  const scrollToCalendar = () => {
    calendarRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    calendarRef.current?.querySelector<HTMLButtonElement>("button:not([disabled])[aria-label]")?.focus({ preventScroll: true });
  };
  const onReserve = () =>
    track("begin_checkout", { item_id: stay.id, item_name: name, value: total ?? undefined, currency: quote.data?.currency ?? "AED", nights, guests });

  const schema = {
    "@context": "https://schema.org",
    "@type": "VacationRental",
    name,
    identifier: String(stay.id),
    url: `https://capitalstayuae.com${stayPath(stay)}`,
    image: stay.images.slice(0, 8).map((i) => i.url),
    description: stay.description.slice(0, 500),
    brand: { "@type": "Brand", name: "Capital Stay" },
    address: { "@type": "PostalAddress", addressLocality: area?.label ?? stay.city, addressRegion: stay.city, addressCountry: "AE" },
    ...(stay.lat && stay.lng ? { latitude: stay.lat, longitude: stay.lng } : {}),
    containsPlace: {
      "@type": "Accommodation",
      additionalType: "EntirePlace",
      occupancy: { "@type": "QuantitativeValue", value: stay.guests },
      numberOfBedrooms: stay.bedrooms,
      numberOfBathroomsTotal: stay.bathrooms,
      amenityFeature: stay.amenities.slice(0, 20).map((a) => ({ "@type": "LocationFeatureSpecification", name: a, value: true })),
    },
  };

  return (
    <div className="bg-white pb-28 lg:pb-20">
      <Helmet>
        <link rel="canonical" href={`https://capitalstayuae.com${stayPath(stay)}`} />
        <script type="application/ld+json">{JSON.stringify(schema)}</script>
      </Helmet>

      <div className="mx-auto max-w-7xl px-4 pt-20 md:pt-28">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500">
          <Link to="/" className="hover:text-slate-900">Home</Link>
          <ChevronRight className="h-3 w-3" aria-hidden="true" />
          <Link to={`/stays${carryQs}`} className="hover:text-slate-900">Stays</Link>
          {area && (
            <>
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
              <Link to={`/stays?dest=${area.slug}`} className="hover:text-slate-900">{area.label}</Link>
            </>
          )}
        </nav>

        <h1 className="mt-3 font-display text-[2rem] font-medium leading-[1.1] text-slate-900 md:text-5xl">{name}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
          <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-blue-600" aria-hidden="true" />{area ? `${area.label}, ${area.city}` : stay.city}</span>
          <span className="inline-flex items-center gap-1.5"><BedDouble className="h-4 w-4 text-slate-400" aria-hidden="true" />{bedroomsLabel(stay.bedrooms)}</span>
          <span className="inline-flex items-center gap-1.5"><Bath className="h-4 w-4 text-slate-400" aria-hidden="true" />{stay.bathrooms} bath{stay.bathrooms === 1 ? "" : "s"}</span>
          <span className="inline-flex items-center gap-1.5"><Users className="h-4 w-4 text-slate-400" aria-hidden="true" />Up to {stay.guests} guests</span>
        </p>

        <div className="mt-5 md:mt-6">
          <Gallery images={stay.images} name={name} />
        </div>

        <div className="mt-8 grid gap-12 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16">
          {/* Main column */}
          <div className="min-w-0">
            {/* Highlights */}
            <ul className="grid gap-4 border-b border-slate-200 pb-8 sm:grid-cols-3">
              {[
                { icon: Sparkles, title: "Spotless on arrival", body: "Professionally cleaned, with fresh linen and towels." },
                { icon: Clock, title: "Easy arrival", body: stay.checkInFrom ? `Check-in from ${hourLabel(stay.checkInFrom)}, check-out by ${hourLabel(stay.checkOut)}.` : "We guide you through check-in." },
                { icon: ShieldCheck, title: "Host on call 24/7", body: "Our local team is a message away." },
              ].map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{title}</span>
                    <span className="block text-[13px] leading-snug text-slate-600">{body}</span>
                  </span>
                </li>
              ))}
            </ul>

            {/* Description */}
            {stay.description && (
              <section className="border-b border-slate-200 py-8" aria-labelledby="about-home">
                <h2 id="about-home" className="font-display text-2xl font-medium text-slate-900 md:text-3xl">About this home</h2>
                <div className={`relative mt-4 whitespace-pre-line text-[15px] leading-relaxed text-slate-700 ${descOpen ? "" : "max-h-48 overflow-hidden"}`}>
                  {stay.description}
                  {!descOpen && stay.description.length > 450 && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white to-transparent" />}
                </div>
                {stay.description.length > 450 && (
                  <button type="button" onClick={() => setDescOpen((o) => !o)} aria-expanded={descOpen} className="mt-3 text-sm font-semibold text-slate-900 underline underline-offset-4">
                    {descOpen ? "Show less" : "Read more"}
                  </button>
                )}
              </section>
            )}

            {/* Amenities */}
            {amenities.length > 0 && (
              <section className="border-b border-slate-200 py-8" aria-labelledby="amenities-h">
                <h2 id="amenities-h" className="font-display text-2xl font-medium text-slate-900 md:text-3xl">What this place offers</h2>
                <ul className="mt-5 grid grid-cols-1 gap-x-8 gap-y-3.5 sm:grid-cols-2">
                  {amenities.slice(0, 10).map((a) => {
                    const Icon = amenityIcon(a);
                    return (
                      <li key={a} className="flex items-center gap-3 text-[15px] text-slate-700">
                        <Icon className="h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" /> {a}
                      </li>
                    );
                  })}
                </ul>
                {amenities.length > 10 && (
                  <button type="button" onClick={() => setAmenitiesOpen(true)} className="mt-6 rounded-xl border border-slate-900 px-5 py-3 text-sm font-semibold text-slate-900 transition hover:bg-slate-50">
                    Show all {amenities.length} amenities
                  </button>
                )}
              </section>
            )}

            {/* Availability */}
            <section ref={calendarRef} id="availability" className="scroll-mt-24 border-b border-slate-200 py-8" aria-labelledby="availability-h">
              <h2 id="availability-h" className="font-display text-2xl font-medium text-slate-900 md:text-3xl">
                {start && end ? `${nights} night${nights > 1 ? "s" : ""} in ${area?.label ?? stay.city}` : "Choose your dates"}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {start && end ? `${formatLong(start)} – ${formatLong(end)}` : `Minimum stay ${Math.max(1, stay.minNights)} night${stay.minNights > 1 ? "s" : ""}. Booked nights are crossed out.`}
              </p>
              <div className="mt-6">
                {calendar.status === "error" ? (
                  <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
                    Live availability isn't loading right now.{" "}
                    <button type="button" className="font-semibold underline" onClick={() => setRetry((r) => r + 1)}>Try again</button> or{" "}
                    <a className="font-semibold underline" href={waHref} target="_blank" rel="noopener noreferrer">ask us on WhatsApp</a>.
                  </p>
                ) : calendar.data ? (
                  <AvailabilityCalendar
                    days={calendar.data}
                    start={start}
                    end={end}
                    onChange={setStay}
                    minNights={stay.minNights}
                    maxNights={stay.maxNights}
                    months={isWide ? 2 : 1}
                  />
                ) : (
                  <div className="h-[340px] animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none" aria-label="Loading availability" />
                )}
              </div>
            </section>

            {/* Things to know */}
            <section className="border-b border-slate-200 py-8" aria-labelledby="know-h">
              <h2 id="know-h" className="font-display text-2xl font-medium text-slate-900 md:text-3xl">Things to know</h2>
              <dl className="mt-5 grid gap-6 sm:grid-cols-3">
                <div>
                  <dt className="text-sm font-semibold text-slate-900">Check-in & out</dt>
                  <dd className="mt-1 text-[14px] leading-relaxed text-slate-600">
                    {stay.checkInFrom !== null && <>Check-in from {hourLabel(stay.checkInFrom)}{stay.checkInUntil ? ` to ${hourLabel(stay.checkInUntil)}` : ""}<br /></>}
                    {stay.checkOut !== null && <>Check-out by {hourLabel(stay.checkOut)}</>}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-semibold text-slate-900">Stay length</dt>
                  <dd className="mt-1 text-[14px] leading-relaxed text-slate-600">
                    Minimum {Math.max(1, stay.minNights)} night{stay.minNights > 1 ? "s" : ""}
                    {stay.maxNights && stay.maxNights < 365 ? `, maximum ${stay.maxNights}` : ""}. For monthly stays, ask us about long-stay rates.
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-semibold text-slate-900">Cancellation</dt>
                  <dd className="mt-1 text-[14px] leading-relaxed text-slate-600">
                    {stay.cancellationPolicy ? `${stay.cancellationPolicy.replace(/^\w/, (c) => c.toUpperCase())} policy. ` : ""}Full terms are shown at checkout before you pay.
                  </dd>
                </div>
              </dl>
              {stay.houseRules && (
                <details className="group mt-6 rounded-2xl bg-slate-50 p-4">
                  <summary className="cursor-pointer list-none text-sm font-semibold text-slate-900 marker:hidden">
                    House rules <span className="text-slate-500 group-open:hidden">· show</span>
                  </summary>
                  <p className="mt-3 whitespace-pre-line text-[14px] leading-relaxed text-slate-600">{stay.houseRules}</p>
                </details>
              )}
            </section>

            {/* Location */}
            {stay.lat && stay.lng && (
              <section className="py-8" aria-labelledby="where-h">
                <h2 id="where-h" className="font-display text-2xl font-medium text-slate-900 md:text-3xl">Where you'll be</h2>
                <p className="mt-1 text-sm text-slate-500">{area ? `${area.label}, ${area.city}` : stay.city}. The exact address is shared after booking.</p>
                <div className="mt-5 overflow-hidden rounded-3xl ring-1 ring-slate-200">
                  <iframe
                    title={`Map of ${area?.label ?? stay.city}`}
                    loading="lazy"
                    className="h-[300px] w-full md:h-[380px]"
                    src={`https://www.openstreetmap.org/export/embed.html?bbox=${stay.lng - 0.012},${stay.lat - 0.008},${stay.lng + 0.012},${stay.lat + 0.008}&layer=mapnik&marker=${stay.lat},${stay.lng}`}
                  />
                </div>
              </section>
            )}
          </div>

          {/* Booking card (desktop) */}
          <aside className="hidden lg:block" aria-label="Book this home">
            <div className="sticky top-24 rounded-3xl bg-white p-6 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.35)] ring-1 ring-slate-200">
              <BookingPanel />
            </div>
          </aside>
        </div>

        {/* More stays */}
        {similar.length > 0 && (
          <section className="mt-6 border-t border-slate-200 pt-12" aria-labelledby="more-h">
            <div className="flex items-end justify-between gap-4">
              <h2 id="more-h" className="font-display text-2xl font-medium text-slate-900 md:text-3xl">More stays you'll like</h2>
              <Link to="/stays" className="shrink-0 text-sm font-semibold text-blue-700 hover:underline">View all</Link>
            </div>
            <ul className="no-scrollbar -mx-4 mt-6 flex snap-x gap-5 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0">
              {others.status === "loading" && !others.data
                ? [0, 1, 2].map((i) => <li key={i} className="w-[78%] shrink-0 md:w-auto"><StayCardSkeleton /></li>)
                : similar.map((s) => (
                    <li key={s.id} className="w-[78%] shrink-0 snap-start md:w-auto">
                      <StayCard stay={s} fromPrice={prices.data?.[String(s.id)]} search={carryQs} compact />
                    </li>
                  ))}
            </ul>
          </section>
        )}
      </div>

      {/* Mobile booking bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <div className="min-w-0">
            {canQuote && total ? (
              <>
                <p className="text-[15px] font-semibold text-slate-900">{formatMoney(total, quote.data?.currency, 2)} <span className="font-normal text-slate-500">total</span></p>
                <button type="button" onClick={scrollToCalendar} className="text-[13px] text-slate-600 underline underline-offset-2">{formatRange(start, end)} · {guests} guest{guests > 1 ? "s" : ""}</button>
              </>
            ) : (
              <>
                <p className="text-[15px] font-semibold text-slate-900">
                  {nightlyFrom ? <>from {formatMoney(nightlyFrom, stay.currency)} <span className="font-normal text-slate-500">/ night</span></> : "Check availability"}
                </p>
                <p className="truncate text-[13px] text-slate-600">{problem ?? (start && !end ? "Select check-out" : "Add dates for exact price")}</p>
              </>
            )}
          </div>
          {canQuote ? (
            <a href={reserveHref} onClick={onReserve} className="shrink-0 rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-700">
              Reserve
            </a>
          ) : (
            <button type="button" onClick={scrollToCalendar} className="shrink-0 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white">
              Choose dates
            </button>
          )}
        </div>
      </div>

      {amenitiesOpen && <AmenitiesDialog amenities={amenities} onClose={() => setAmenitiesOpen(false)} />}
    </div>
  );

  function BookingPanel() {
    return (
      <div>
        <p className="text-slate-900">
          {canQuote && total ? (
            <><span className="text-2xl font-semibold">{formatMoney(total, quote.data?.currency, 2)}</span> <span className="text-slate-500">for {nights} night{nights > 1 ? "s" : ""}</span></>
          ) : nightlyFrom ? (
            <><span className="text-slate-500">from </span><span className="text-2xl font-semibold">{formatMoney(nightlyFrom, stay!.currency)}</span><span className="text-slate-500"> / night</span></>
          ) : (
            <span className="text-lg font-semibold">Add dates for prices</span>
          )}
        </p>

        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-300">
          <button type="button" onClick={scrollToCalendar} className="grid w-full grid-cols-2 text-left transition hover:bg-slate-50">
            <span className="border-r border-slate-300 px-4 py-3">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Check-in</span>
              <span className={`block text-sm ${start ? "font-medium text-slate-900" : "text-slate-400"}`}>{start ? formatLong(start).replace(/ \d{4}$/, "") : "Add date"}</span>
            </span>
            <span className="px-4 py-3">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Check-out</span>
              <span className={`block text-sm ${end ? "font-medium text-slate-900" : "text-slate-400"}`}>{end ? formatLong(end).replace(/ \d{4}$/, "") : "Add date"}</span>
            </span>
          </button>
          <div className="flex items-center justify-between border-t border-slate-300 px-4 py-3">
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500" id="guests-label">Guests</span>
              <span className="block text-sm font-medium text-slate-900" aria-live="polite">{guests} guest{guests > 1 ? "s" : ""}</span>
            </div>
            <div className="flex items-center gap-2" role="group" aria-labelledby="guests-label">
              <button type="button" onClick={() => setGuests(guests - 1)} disabled={guests <= 1} aria-label="Fewer guests" className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 text-slate-700 hover:border-slate-900 disabled:opacity-30"><Minus className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={() => setGuests(guests + 1)} disabled={guests >= maxGuests} aria-label="More guests" className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 text-slate-700 hover:border-slate-900 disabled:opacity-30"><Plus className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </div>
        {guests >= maxGuests && <p className="mt-2 text-xs text-slate-500">This home sleeps up to {maxGuests} guests.</p>}

        {problem && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">{problem}</p>}

        {canQuote ? (
          <>
            <a
              href={reserveHref}
              onClick={onReserve}
              aria-disabled={!total}
              className="mt-4 flex w-full items-center justify-center rounded-xl bg-blue-600 px-6 py-3.5 text-[15px] font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              Reserve
            </a>
            <p className="mt-2 text-center text-xs text-slate-500">You'll confirm and pay securely on the next step.</p>
            <div className="mt-5" aria-live="polite">
              {quote.status === "loading" ? (
                <div className="space-y-2" aria-label="Calculating price">
                  {[0, 1, 2].map((i) => <div key={i} className="h-4 animate-pulse rounded bg-slate-100" />)}
                </div>
              ) : quote.status === "error" ? (
                <p className="text-sm text-slate-600">We couldn't calculate the total just now; you'll see it at checkout.</p>
              ) : quote.data ? (
                <dl className="space-y-2.5 text-[15px]">
                  {quote.data.lines.map((l) => (
                    <div key={l.label} className="flex justify-between gap-4 text-slate-600">
                      <dt>{l.label === "Base rate" && nights ? `${formatMoney(l.amount / nights, quote.data!.currency)} × ${nights} night${nights > 1 ? "s" : ""}` : l.label}</dt>
                      <dd className="tabular-nums">{formatMoney(l.amount, quote.data!.currency, 2)}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between gap-4 border-t border-slate-200 pt-3 font-semibold text-slate-900">
                    <dt>Total</dt>
                    <dd className="tabular-nums">{total !== null ? formatMoney(total, quote.data.currency, 2) : "—"}</dd>
                  </div>
                </dl>
              ) : null}
            </div>
          </>
        ) : (
          <button type="button" onClick={scrollToCalendar} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-3.5 text-[15px] font-semibold text-white transition hover:bg-blue-700">
            <CalendarDays className="h-4 w-4" aria-hidden="true" /> {start && !end ? "Select check-out" : "Check availability"}
          </button>
        )}

        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track("contact", { method: "whatsapp", location: "stay", item_id: id })}
          className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900"
        >
          <MessageCircle className="h-4 w-4 text-[#128C7E]" aria-hidden="true" /> Ask about this home
        </a>
      </div>
    );
  }
}

function rank(a: string) {
  const i = AMENITY_PRIORITY.findIndex((p) => a.toLowerCase().includes(p));
  return i === -1 ? 99 : i;
}

function AmenitiesDialog({ amenities, onClose }: { amenities: string[]; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      opener?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[10050] flex items-end justify-center bg-slate-950/60 md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="all-amenities"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-t-3xl bg-white md:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="all-amenities" className="font-display text-2xl font-medium text-slate-900">All amenities</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        <ul className="grid gap-x-6 gap-y-3 overflow-y-auto px-6 py-5 sm:grid-cols-2">
          {amenities.map((a) => {
            const Icon = amenityIcon(a);
            return <li key={a} className="flex items-center gap-3 text-[15px] text-slate-700"><Icon className="h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" /> {a}</li>;
          })}
        </ul>
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse px-4 pb-24 pt-24 motion-reduce:animate-none md:pt-32" aria-busy="true" aria-label="Loading home">
      <div className="h-3 w-40 rounded bg-slate-200" />
      <div className="mt-4 h-10 w-3/4 rounded bg-slate-200" />
      <div className="mt-3 h-4 w-1/2 rounded bg-slate-200" />
      <div className="mt-6 aspect-[4/3] rounded-3xl bg-slate-200 md:aspect-auto md:h-[480px]" />
    </div>
  );
}
