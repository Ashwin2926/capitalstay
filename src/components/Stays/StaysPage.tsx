import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BedDouble, Bath, Users, Search, Star, SlidersHorizontal, RefreshCw, ChevronDown } from "lucide-react";
import PageHeader from "../Pageheader/PageHeader";
import { useSeo } from "../../hooks/useSeo";
import { BOOKING_SITE, type Listing, formatMoney, formatShortDate, getCachedListings, getListings, isValidISO, listingTitle, prefetchStay } from "../lib/hostaway";
import FadeImage from "./FadeImage";
import SearchSheet, { Chip, type SheetSection } from "./SearchSheet";
import { type StayFilters, filterListings } from "./filters";

type Sort = "recommended" | "price-asc" | "price-desc" | "guests";
const SORT_LABELS: Record<Sort, string> = {
  recommended: "Recommended",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  guests: "Most guests",
};

export default function StaysPage() {
  useSeo({
    title: "Holiday Homes to Book in Dubai & the UAE",
    description:
      "Browse Capital Stay holiday homes with live availability and prices. Pick your dates, see the total and book securely.",
    keywords: "book holiday home Dubai, short stay apartments Dubai, Capital Stay stays",
  });

  const [params, setParams] = useSearchParams();
  const [listings, setListings] = useState<Listing[] | null>(() => getCachedListings());
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState<SheetSection | null>(null);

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
  const start = isValidISO(params.get("start")) ? params.get("start")! : "";
  const filters: StayFilters = {
    q: params.get("q") ?? "",
    city: params.get("city") ?? "",
    bedrooms: params.get("bedrooms") ?? "",
    guests: Math.max(1, Number(params.get("guests")) || 1),
    start,
    end: start && isValidISO(params.get("end")) && params.get("end")! > start ? params.get("end")! : "",
  };
  const sort = (params.get("sort") as Sort) in SORT_LABELS ? (params.get("sort") as Sort) : "recommended";

  const update = (patch: Partial<StayFilters> & { sort?: Sort }) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === "" || v === null || (k === "guests" && v === 1) || (k === "sort" && v === "recommended")) next.delete(k);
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
    let out = filterListings(listings, filters);
    // A search with no matches (e.g. from the home page) falls back to every home rather than a dead end.
    if (out.length === 0 && filters.q) out = filterListings(listings, { ...filters, q: "" });
    const price = (l: Listing) => l.price ?? Infinity;
    if (sort === "price-asc") out.sort((a, b) => price(a) - price(b));
    if (sort === "price-desc") out.sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
    if (sort === "guests") out.sort((a, b) => (b.guests ?? 0) - (a.guests ?? 0));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listings, params]);

  const closeSheet = useCallback(() => setSheet(null), []);
  const applySheet = (f: StayFilters) => {
    update({ ...f, sort });
    setSheet(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const whereLabel = filters.q.trim() || filters.city || "Anywhere";
  const whenLabel = filters.start && filters.end ? `${formatShortDate(filters.start)} – ${formatShortDate(filters.end)}` : "Any dates";
  const whoLabel = filters.guests > 1 ? `${filters.guests} guests` : "Add guests";
  const extraFilters = (filters.bedrooms ? 1 : 0) + (filters.guests > 1 ? 1 : 0);
  const hasAny = !!(filters.q || filters.city || filters.bedrooms || filters.guests > 1 || filters.start);

  const linkParams = new URLSearchParams();
  if (filters.start && filters.end) {
    linkParams.set("start", filters.start);
    linkParams.set("end", filters.end);
  }
  if (filters.guests > 1) linkParams.set("guests", String(filters.guests));
  const linkQs = linkParams.toString() ? `?${linkParams}` : "";

  return (
    <>
      {/* Desktop keeps the photo header; phones get a compact app-style title */}
      <div className="hidden md:block">
        <PageHeader
          title="Book a Stay"
          description="Live availability and prices for every Capital Stay home. Choose your dates, see the full price, then book securely."
          backgroundImage="../assets/dining.webp"
          breadcrumbs={[
            { name: "Home", href: "/" },
            { name: "Book a Stay", href: "" },
          ]}
        />
      </div>
      <div className="bg-white px-4 pb-1 pt-20 md:hidden">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Capital Stay</p>
        <h1 className="mt-1 font-display text-[2rem] font-semibold leading-none text-gray-900">Book a Stay</h1>
      </div>

      <section className="min-h-[60vh] bg-gray-50 pb-16 md:pb-24">
        {/* Search */}
        <div className="sticky top-16 z-30 bg-white/90 backdrop-blur-xl md:border-b md:border-gray-200/80">
          <div className="container mx-auto max-w-6xl px-4 py-3">
            {/* Phone: one pill + filter button */}
            <div className="flex items-center gap-2 md:hidden">
              <button
                type="button"
                onClick={() => setSheet("where")}
                className="flex h-14 min-w-0 flex-1 items-center gap-3 rounded-full bg-white pl-4 pr-3 text-left shadow-[0_2px_14px_rgba(15,23,42,0.12)] ring-1 ring-gray-900/5 active:scale-[0.99] transition-transform"
              >
                <Search className="h-5 w-5 shrink-0 text-gray-900" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate text-[0.95rem] font-semibold text-gray-900">{whereLabel === "Anywhere" ? "Where to?" : whereLabel}</span>
                  <span className="block truncate text-xs text-gray-500">
                    {whenLabel} · {whoLabel}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSheet("who")}
                aria-label={`Filters${extraFilters ? `, ${extraFilters} active` : ""}`}
                className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full border border-gray-200 bg-white text-gray-900 shadow-sm"
              >
                <SlidersHorizontal className="h-5 w-5" aria-hidden />
                {extraFilters > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-slate-900 px-1 text-[0.65rem] font-bold text-white ring-2 ring-white">
                    {extraFilters}
                  </span>
                )}
              </button>
            </div>

            {/* Tablet & desktop: segmented pill */}
            <div className="mx-auto hidden max-w-3xl items-center rounded-full bg-white p-1.5 shadow-[0_4px_24px_rgba(15,23,42,0.10)] ring-1 ring-gray-900/5 md:flex">
              <Segment label="Where" value={whereLabel} muted={whereLabel === "Anywhere"} onClick={() => setSheet("where")} className="flex-[1.4]" />
              <Divider />
              <Segment label="When" value={whenLabel} muted={!filters.start} onClick={() => setSheet("when")} />
              <Divider />
              <Segment label="Who" value={whoLabel} muted={filters.guests <= 1} onClick={() => setSheet("who")} />
              <button
                type="button"
                onClick={() => setSheet("where")}
                aria-label="Search"
                className="ml-1 grid h-12 w-12 shrink-0 place-items-center rounded-full bg-slate-900 text-white transition-colors hover:bg-slate-800"
              >
                <Search className="h-5 w-5" aria-hidden />
              </button>
            </div>

            {/* Quick area chips */}
            {cities.length > 1 && (
              <div className="no-scrollbar mx-auto mt-3 hidden max-w-3xl justify-center gap-2 md:flex">
                <Chip active={!filters.city} onClick={() => update({ city: "" })}>
                  All areas
                </Chip>
                {cities.map((c) => (
                  <Chip key={c} active={filters.city === c} onClick={() => update({ city: filters.city === c ? "" : c })}>
                    {c}
                  </Chip>
                ))}
              </div>
            )}
          </div>
        </div>

            {/* Quick area chips (phones: scroll away with the page) */}
        {cities.length > 1 && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto border-b border-gray-200/80 bg-white px-4 pb-3 md:hidden">
            <Chip active={!filters.city} onClick={() => update({ city: "" })}>
              All areas
            </Chip>
            {cities.map((c) => (
              <Chip key={c} active={filters.city === c} onClick={() => update({ city: filters.city === c ? "" : c })}>
                {c}
              </Chip>
            ))}
          </div>
        )}
        <div className="container mx-auto max-w-6xl px-4 pt-5 md:pt-8">
          {error ? (
            <ErrorState
              message={error}
              onRetry={() => {
                setError(null);
                setAttempt((a) => a + 1);
              }}
            />
          ) : !listings ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-6 lg:grid-cols-3" aria-busy="true" aria-label="Loading homes">
              {Array.from({ length: 6 }, (_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          ) : (
            <>
              <div className="mb-4 flex items-center justify-between gap-3">
                <p className="text-sm text-gray-600" aria-live="polite">
                  <strong className="font-semibold text-gray-900">{results.length}</strong> {results.length === 1 ? "home" : "homes"}
                  {hasAny && (
                    <button
                      type="button"
                      onClick={() => setParams(new URLSearchParams(), { replace: true })}
                      className="ml-3 font-semibold text-gray-900 underline underline-offset-4"
                    >
                      Clear
                    </button>
                  )}
                </p>
                <label className="relative inline-flex items-center">
                  <span className="sr-only">Sort homes</span>
                  <select
                    value={sort}
                    onChange={(e) => update({ sort: e.target.value as Sort })}
                    className="h-10 appearance-none rounded-full border border-gray-200 bg-white pl-4 pr-9 text-sm font-medium text-gray-900 shadow-sm outline-none focus:border-slate-900"
                  >
                    {Object.entries(SORT_LABELS).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-gray-500" aria-hidden />
                </label>
              </div>

              {filters.q && results.length > 0 && listings && filterListings(listings, filters).length === 0 && (
                <p className="mb-4 rounded-2xl bg-white px-4 py-3 text-sm text-gray-700 ring-1 ring-gray-200">
                  No homes match “{filters.q}” yet, so here are all our homes{filters.guests > 1 || filters.bedrooms ? " that fit your group" : ""}.
                </p>
              )}
              {results.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-gray-300 bg-white p-10 text-center">
                  <p className="font-display text-2xl text-gray-900">No homes match your search</p>
                  <p className="mt-2 text-gray-600">Try another area, fewer bedrooms or a smaller group.</p>
                  <button
                    type="button"
                    onClick={() => setParams(new URLSearchParams(), { replace: true })}
                    className="mt-5 inline-flex h-12 items-center rounded-2xl bg-slate-900 px-6 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-6 lg:grid-cols-3">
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

      <SearchSheet
        open={sheet !== null}
        focus={sheet ?? "where"}
        initial={filters}
        listings={listings ?? []}
        cities={cities}
        onApply={applySheet}
        onClose={closeSheet}
      />
    </>
  );
}

function Segment({ label, value, muted, onClick, className = "" }: { label: string; value: string; muted: boolean; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={`min-w-0 flex-1 rounded-full px-5 py-2 text-left transition-colors hover:bg-gray-100 ${className}`}>
      <span className="block text-[0.7rem] font-semibold uppercase tracking-wide text-gray-900">{label}</span>
      <span className={`block truncate text-sm ${muted ? "text-gray-500" : "font-medium text-gray-900"}`}>{value}</span>
    </button>
  );
}

const Divider = () => <span className="h-8 w-px shrink-0 bg-gray-200" aria-hidden />;

// ---------------------------------------------------------------- pieces

function StayCard({ listing: l, href, eager }: { listing: Listing; href: string; eager: boolean }) {
  // Most specific place only ("Dubai Marina", not "Dubai, Dubai Marina"); the detail page shows both.
  const place = l.area && l.area !== l.city ? l.area : l.city;
  // Full-size first photo: Hostaway's thumbnail is too small and looks blurry on retina screens.
  const img = l.images[0]?.url ?? l.thumbnail;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const facts = [
    l.guests ? plural(l.guests, "guest", "guests") : null,
    l.bedrooms === 0 ? "Studio" : l.bedrooms ? plural(l.bedrooms, "bedroom", "bedrooms") : null,
    l.bathrooms ? plural(l.bathrooms, "bath", "baths") : null,
  ].filter(Boolean) as string[];
  return (
    <Link
      to={href}
      onPointerEnter={() => prefetchStay(l.id)}
      onTouchStart={() => prefetchStay(l.id)}
      onFocus={() => prefetchStay(l.id)}
      className="group block h-full rounded-2xl no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-4"
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-gradient-to-br from-gray-100 to-gray-200 shadow-sm sm:aspect-[4/3]">
        {img && (
          <FadeImage
            src={img}
            alt=""
            loading={eager ? "eager" : "lazy"}
            fetchPriority={eager ? "high" : "auto"}
            sizes="(min-width: 1024px) 33vw, 50vw"
            className="h-full w-full object-cover group-hover:scale-[1.03] [transition-property:opacity,transform]"
          />
        )}
        {l.rating ? (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-gray-900 shadow-sm sm:left-3 sm:top-3 sm:text-xs">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden />
            {(l.rating > 5 ? l.rating / 2 : l.rating).toFixed(1)}
          </span>
        ) : null}
      </div>
      <div className="px-0.5 pt-2.5 sm:pt-3">
        {place && <p className="text-[10.5px] font-semibold uppercase leading-tight tracking-[0.06em] text-gray-500 sm:text-xs">{place}</p>}
        <h3 className="mt-1 text-[13px] font-semibold leading-[1.3] text-gray-900 [overflow-wrap:anywhere] sm:font-display sm:text-xl sm:leading-snug">{listingTitle(l.name)}</h3>
        {facts.length > 0 && (
          <p className="mt-1 text-[11.5px] leading-snug text-gray-500 sm:text-sm">
            {facts.map((f, i) => (
              <span key={f} className="whitespace-nowrap">
                {i > 0 && " · "}
                {f}
              </span>
            ))}
          </p>
        )}
        {l.price ? (
          <p className="mt-1.5 text-[13px] text-gray-600 sm:text-sm">
            <span className="font-semibold text-gray-900">{formatMoney(Math.round(l.price), l.currency)}</span> / night
          </p>
        ) : null}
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

function CardSkeleton() {
  return (
    <div>
      <div className="aspect-[4/5] animate-pulse rounded-2xl bg-gray-200 sm:aspect-[4/3]" />
      <div className="space-y-2 px-0.5 pt-3">
        <div className="h-3 w-1/3 animate-pulse rounded bg-gray-100" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-gray-200" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-gray-100" />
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
