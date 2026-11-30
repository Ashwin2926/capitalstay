import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BedDouble, Bath, Users, Search, MapPin, Star, SlidersHorizontal, X, RefreshCw } from "lucide-react";
import PageHeader from "../Pageheader/PageHeader";
import { useSeo } from "../../hooks/useSeo";
import {
  BOOKING_SITE,
  type Listing,
  addDays,
  formatMoney,
  getListings,
  isValidISO,
  listingPlace,
  toISO,
} from "../lib/hostaway";
import GuestStepper from "./GuestStepper";

type Sort = "recommended" | "price-asc" | "price-desc" | "guests";
const BEDROOM_OPTIONS = [
  { value: "", label: "Any" },
  { value: "0", label: "Studio" },
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3+" },
];

export default function StaysPage() {
  useSeo({
    title: "Holiday Homes to Book in Dubai & the UAE",
    description:
      "Browse Capital Stay holiday homes with live availability and prices. Pick your dates, see the total and book securely.",
    keywords: "book holiday home Dubai, short stay apartments Dubai, Capital Stay stays",
  });

  const [params, setParams] = useSearchParams();
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    getListings()
      .then((l) => alive && setListings(l))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [attempt]);

  // Filters live in the URL so results can be shared and survive the back button.
  const q = params.get("q") ?? "";
  const city = params.get("city") ?? "";
  const bedrooms = params.get("bedrooms") ?? "";
  const guests = Math.max(1, Number(params.get("guests")) || 1);
  const sort = (params.get("sort") as Sort) || "recommended";
  const start = isValidISO(params.get("start")) ? params.get("start")! : "";
  const end = isValidISO(params.get("end")) && start && params.get("end")! > start ? params.get("end")! : "";

  const update = (patch: Record<string, string | number | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "" || (k === "guests" && v === 1) || (k === "sort" && v === "recommended")) next.delete(k);
      else next.set(k, String(v));
    }
    setParams(next, { replace: true });
  };

  const cities = useMemo(() => {
    const counts = new Map<string, number>();
    listings?.forEach((l) => l.city && counts.set(l.city, (counts.get(l.city) ?? 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [listings]);

  const results = useMemo(() => {
    if (!listings) return [];
    const needle = q.trim().toLowerCase();
    const out = listings.filter((l) => {
      if (needle && ![l.name, l.city, l.area].some((s) => s?.toLowerCase().includes(needle))) return false;
      if (city && l.city !== city) return false;
      if (guests > 1 && (l.guests ?? 0) < guests) return false;
      if (bedrooms !== "") {
        const b = l.bedrooms ?? 0;
        if (bedrooms === "3" ? b < 3 : b !== Number(bedrooms)) return false;
      }
      return true;
    });
    const price = (l: Listing) => l.price ?? Infinity;
    if (sort === "price-asc") out.sort((a, b) => price(a) - price(b));
    if (sort === "price-desc") out.sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
    if (sort === "guests") out.sort((a, b) => (b.guests ?? 0) - (a.guests ?? 0));
    return out;
  }, [listings, q, city, guests, bedrooms, sort]);

  const activeFilters = [city, bedrooms, guests > 1 ? "g" : ""].filter(Boolean).length;
  const today = toISO(new Date());
  const linkParams = new URLSearchParams();
  if (start && end) {
    linkParams.set("start", start);
    linkParams.set("end", end);
  }
  if (guests > 1) linkParams.set("guests", String(guests));
  const linkQs = linkParams.toString() ? `?${linkParams}` : "";

  return (
    <>
      <PageHeader
        title="Book a Stay"
        description="Live availability and prices for every Capital Stay home. Choose your dates, see the full price, then book securely."
        backgroundImage="../assets/dining.webp"
        breadcrumbs={[
          { name: "Home", href: "/" },
          { name: "Book a Stay", href: "" },
        ]}
      />

      <section className="bg-gray-50 pb-16 md:pb-24">
        {/* Search bar */}
        <div className="md:sticky md:top-16 z-30 bg-white/95 backdrop-blur border-b border-gray-200 shadow-sm">
          <div className="container mx-auto max-w-6xl px-4 py-3">
            <div className="flex flex-wrap items-end gap-2 md:gap-3">
              <label className="relative flex-1 min-w-0 md:min-w-[12rem]">
                <span className="sr-only">Search by name or area</span>
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => update({ q: e.target.value })}
                  placeholder="Search by name or area"
                  className="w-full h-11 rounded-xl border border-gray-300 bg-white pl-9 pr-3 text-[0.95rem] text-gray-900 placeholder:text-gray-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
                />
              </label>

              <div className="order-last grid w-full grid-cols-2 gap-2 sm:order-none sm:w-auto">
                <DateField label="Check-in" value={start} min={today} onChange={(v) => update({ start: v, end: end && v && end <= v ? null : end })} />
                <DateField
                  label="Check-out"
                  value={end}
                  min={start ? addDays(start, 1) : addDays(today, 1)}
                  onChange={(v) => update({ end: v })}
                  disabled={!start}
                />
              </div>

              <button
                type="button"
                onClick={() => setFiltersOpen((o) => !o)}
                aria-expanded={filtersOpen}
                aria-controls="stay-filters"
                className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-gray-300 bg-white px-3 sm:px-4 text-sm font-medium text-gray-800 hover:border-gray-400 transition-colors"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden />
                <span className="sr-only sm:not-sr-only">Filters</span>
                {activeFilters > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-slate-900 px-1.5 text-[0.7rem] font-semibold text-white">
                    {activeFilters}
                  </span>
                )}
              </button>
            </div>

            {filtersOpen && (
              <div id="stay-filters" className="mt-3 grid gap-4 border-t border-gray-100 pt-3 md:grid-cols-[1fr_auto_auto] md:items-start">
                {cities.length > 1 && (
                  <fieldset>
                    <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">Area</legend>
                    <div className="flex flex-wrap gap-1.5">
                      <Chip active={!city} onClick={() => update({ city: null })}>All</Chip>
                      {cities.map((c) => (
                        <Chip key={c} active={city === c} onClick={() => update({ city: city === c ? null : c })}>
                          {c}
                        </Chip>
                      ))}
                    </div>
                  </fieldset>
                )}
                <fieldset>
                  <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">Bedrooms</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {BEDROOM_OPTIONS.map((o) => (
                      <Chip key={o.label} active={bedrooms === o.value} onClick={() => update({ bedrooms: o.value || null })}>
                        {o.label}
                      </Chip>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-500">Guests</span>
                  <GuestStepper value={guests} min={1} max={16} onChange={(g) => update({ guests: g })} />
                </div>
                {activeFilters > 0 && (
                  <button
                    type="button"
                    onClick={() => update({ city: null, bedrooms: null, guests: 1 })}
                    className="justify-self-start text-sm font-medium text-brand-700 underline underline-offset-4 md:col-span-3"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="container mx-auto max-w-6xl px-4 pt-6 md:pt-8">
          {error ? (
            <ErrorState
              message={error}
              onRetry={() => {
                setError(null);
                setAttempt((a) => a + 1);
              }}
            />
          ) : !listings ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading homes">
              {Array.from({ length: 6 }, (_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-gray-600" aria-live="polite">
                  <strong className="text-gray-900">{results.length}</strong> {results.length === 1 ? "home" : "homes"}
                  {start && end ? " · check dates on each home" : ""}
                </p>
                <label className="flex items-center gap-2 text-sm text-gray-600">
                  Sort
                  <select
                    value={sort}
                    onChange={(e) => update({ sort: e.target.value })}
                    className="h-9 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-900 focus:border-brand-600 outline-none"
                  >
                    <option value="recommended">Recommended</option>
                    <option value="price-asc">Price: low to high</option>
                    <option value="price-desc">Price: high to low</option>
                    <option value="guests">Most guests</option>
                  </select>
                </label>
              </div>

              {results.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
                  <p className="font-display text-2xl text-gray-900">No homes match those filters</p>
                  <p className="mt-2 text-gray-600">Try another area, fewer bedrooms or a smaller group.</p>
                  <button
                    type="button"
                    onClick={() => setParams(new URLSearchParams(), { replace: true })}
                    className="mt-5 inline-flex h-11 items-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {results.map((l, i) => (
                    <li key={l.id}>
                      <StayCard listing={l} href={`/stays/${l.id}${linkQs}`} eager={i < 3} />
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}

// ---------------------------------------------------------------- pieces

function StayCard({ listing: l, href, eager }: { listing: Listing; href: string; eager: boolean }) {
  const place = listingPlace(l);
  const img = l.thumbnail ?? l.images[0]?.url;
  return (
    <Link
      to={href}
      className="group block h-full overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-200 transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-brand-600 no-underline"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-gray-200">
        {img && (
          <img
            src={img}
            alt=""
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        )}
        {l.rating ? (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-gray-900 shadow">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden />
            {(l.rating > 5 ? l.rating / 2 : l.rating).toFixed(1)}
          </span>
        ) : null}
      </div>
      <div className="p-4">
        <h3 className="font-display text-xl font-semibold leading-snug text-gray-900 line-clamp-2">{l.name}</h3>
        {place && (
          <p className="mt-1 flex items-center gap-1 text-sm text-gray-500">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {place}
          </p>
        )}
        <Facts listing={l} className="mt-3" />
        <div className="mt-4 flex items-end justify-between border-t border-gray-100 pt-3">
          {l.price ? (
            <p className="text-sm text-gray-600">
              From <span className="text-lg font-semibold text-gray-900">{formatMoney(l.price, l.currency)}</span> / night
            </p>
          ) : (
            <p className="text-sm text-gray-600">See prices</p>
          )}
          <span className="text-sm font-semibold text-brand-700 group-hover:underline underline-offset-4">View</span>
        </div>
      </div>
    </Link>
  );
}

export function Facts({ listing: l, className = "" }: { listing: Listing; className?: string }) {
  const items = [
    l.guests ? { icon: Users, label: `${l.guests} ${l.guests === 1 ? "guest" : "guests"}` } : null,
    l.bedrooms !== null ? { icon: BedDouble, label: l.bedrooms === 0 ? "Studio" : `${l.bedrooms} ${l.bedrooms === 1 ? "bedroom" : "bedrooms"}` } : null,
    l.bathrooms ? { icon: Bath, label: `${l.bathrooms} ${l.bathrooms === 1 ? "bath" : "baths"}` } : null,
  ].filter(Boolean) as { icon: typeof Users; label: string }[];
  return (
    <ul className={`flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-700 ${className}`}>
      {items.map(({ icon: Icon, label }) => (
        <li key={label} className="inline-flex items-center gap-1.5">
          <Icon className="h-4 w-4 text-gray-400" aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-9 rounded-full border px-3.5 text-sm font-medium transition-colors ${
        active ? "border-slate-900 bg-slate-900 text-white" : "border-gray-300 bg-white text-gray-800 hover:border-gray-500"
      }`}
    >
      {children}
    </button>
  );
}

function DateField({
  label,
  value,
  min,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  min: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`relative block ${disabled ? "opacity-60" : ""}`}>
      <span className="absolute left-3 top-1.5 text-[0.65rem] font-semibold uppercase tracking-wide text-gray-500">{label}</span>
      <input
        type="date"
        value={value}
        min={min}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full sm:w-40 rounded-xl border border-gray-300 bg-white px-3 pt-4 text-sm text-gray-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
      />
      {value && !disabled && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={`Clear ${label.toLowerCase()}`}
          className="absolute right-8 top-1/2 -translate-y-1/2 hidden rounded p-0.5 text-gray-400 hover:text-gray-700 sm:block"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      )}
    </label>
  );
}

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-gray-200">
      <div className="aspect-[4/3] animate-pulse bg-gray-200" />
      <div className="space-y-3 p-4">
        <div className="h-5 w-3/4 animate-pulse rounded bg-gray-200" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-gray-100" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-gray-100" />
      </div>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  title = "Live availability is unavailable right now",
}: {
  message: string;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <div role="alert" className="mx-auto max-w-lg rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-gray-200">
      <p className="font-display text-2xl text-gray-900">{title}</p>
      <p className="mt-2 text-gray-600">{message}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-900 hover:border-gray-500"
        >
          <RefreshCw className="h-4 w-4" aria-hidden /> Try again
        </button>
        )}
        <a
          href={BOOKING_SITE}
          className="inline-flex h-11 items-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 no-underline"
        >
          Book on our booking site
        </a>
      </div>
    </div>
  );
}
