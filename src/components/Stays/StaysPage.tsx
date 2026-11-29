import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { SlidersHorizontal, Search, X, MessageCircle, RefreshCw } from "lucide-react";
import { useSeo } from "../../hooks/useSeo";
import { staysApi } from "../../lib/stays/api";
import { DESTINATIONS, destinationLabel, matchesDestination } from "../../lib/stays/areas";
import { formatRange, isValidISO, nightsBetween, todayISO } from "../../lib/stays/dates";
import { useAsync } from "../../lib/stays/useAsync";
import { track } from "../../lib/stays/analytics";
import StayCard, { StayCardSkeleton } from "./StayCard";
import StaySearchForm, { type SearchValues } from "./StaySearchForm";

const BEDROOM_OPTIONS = [
  { value: "", label: "Any" },
  { value: "0", label: "Studio" },
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3+" },
];

const SORTS = [
  { value: "", label: "Recommended" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "guests-desc", label: "Most guests" },
];

const WHATSAPP = "https://wa.me/971547047913?text=" + encodeURIComponent("Hi Capital Stay, I'm looking for a stay. Can you help?");

export default function StaysPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [retry, setRetry] = useState(0);

  // --- Read and sanitise the URL ---
  const dest = DESTINATIONS.some((d) => d.value === params.get("dest")) ? params.get("dest")! : "";
  let start = isValidISO(params.get("start")) ? params.get("start")! : "";
  let end = isValidISO(params.get("end")) ? params.get("end")! : "";
  if (!start || !end || end <= start || start < todayISO()) {
    start = "";
    end = "";
  }
  const guests = Math.min(16, Math.max(1, Number(params.get("guests")) || 1));
  const beds = ["0", "1", "2", "3"].includes(params.get("beds") ?? "") ? params.get("beds")! : "";
  const sort = SORTS.some((s) => s.value === params.get("sort")) ? params.get("sort")! : "";
  const hasDates = !!start;

  const destName = destinationLabel(dest);
  useSeo({
    title: destName ? `Holiday homes in ${destName.replace(/^All of /, "")}` : "Holiday homes & short stays in Dubai",
    description:
      "Browse Capital Stay's furnished holiday homes in Dubai, Fujairah and Sharjah. Live availability, real prices and secure booking.",
  });

  // --- Data ---
  const listingsKey = `${start}|${end}|${hasDates ? guests : ""}|${retry}`;
  const listings = useAsync(
    listingsKey,
    (signal) => staysApi.listings(hasDates ? { start, end, guests } : {}, signal),
    { keepPrevious: true, retryToken: retry },
  );
  const prices = useAsync("prices", (signal) => staysApi.prices(signal).then((r) => r.prices));

  const results = useMemo(() => {
    const all = listings.data ?? [];
    const list = all.filter(
      (s) =>
        matchesDestination(s, dest) &&
        s.guests >= guests &&
        (beds === "" || (beds === "3" ? s.bedrooms >= 3 : s.bedrooms === Number(beds))),
    );
    const price = (id: number) => prices.data?.[String(id)];
    const byPrice = (dir: 1 | -1) => (a: (typeof list)[0], b: (typeof list)[0]) => {
      const pa = price(a.id);
      const pb = price(b.id);
      if (pa === undefined && pb === undefined) return 0;
      if (pa === undefined) return 1;
      if (pb === undefined) return -1;
      return (pa - pb) * dir;
    };
    // Recommended: Dubai first, then the other emirates, keeping Hostaway's order within each.
    if (sort === "") list.sort((a, b) => Number(b.city === "Dubai") - Number(a.city === "Dubai"));
    if (sort === "price-asc") list.sort(byPrice(1));
    if (sort === "price-desc") list.sort(byPrice(-1));
    if (sort === "guests-desc") list.sort((a, b) => b.guests - a.guests);
    return list;
  }, [listings.data, prices.data, dest, guests, beds, sort]);

  // --- URL updates ---
  const update = (patch: Record<string, string>, push = false) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, val]) => (val ? next.set(k, val) : next.delete(k)));
    setParams(next, { replace: !push });
  };

  const onSearch = (v: SearchValues) => {
    update({ dest: v.dest, start: v.start, end: v.end, guests: v.guests > 1 ? String(v.guests) : "" }, true);
    setSearchOpen(false);
    track("search", { search_term: v.dest || "any", start_date: v.start, end_date: v.end, guests: v.guests });
  };

  const filtersActive = !!(dest || hasDates || guests > 1 || beds);
  const clearAll = () => {
    setParams(new URLSearchParams(sort ? { sort } : {}), { replace: false });
    track("clear_filters");
  };

  const carry = new URLSearchParams();
  if (hasDates) {
    carry.set("start", start);
    carry.set("end", end);
  }
  if (guests > 1) carry.set("guests", String(guests));
  const carryQs = carry.toString() ? `?${carry}` : "";

  const summary = [destName || "Any destination", hasDates ? formatRange(start, end) : "Any dates", `${guests} guest${guests > 1 ? "s" : ""}`];
  const loading = listings.status === "loading" && !listings.data;
  const refreshing = listings.status === "loading" && !!listings.data;

  return (
    <div className="bg-[#fafaf8] pb-20">
      <Helmet>
        <link rel="canonical" href="https://capitalstayuae.com/stays" />
      </Helmet>

      {/* Header */}
      <header className="relative overflow-hidden bg-slate-900 px-4 pb-16 pt-24 text-white md:pb-28 md:pt-32">
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-blue-600/25 blur-[120px]" />
        <div className="relative mx-auto max-w-7xl">
          <nav aria-label="Breadcrumb" className="hidden text-xs text-white/60 md:block">
            <Link to="/" className="hover:text-white">Home</Link>
            <span className="mx-2" aria-hidden="true">/</span>
            <span aria-current="page" className="text-white/90">Stays</span>
          </nav>
          <h1 className="font-display text-[2.4rem] font-medium leading-[1.05] md:mt-4 md:text-6xl">
            {destName ? <>Stays in <em className="italic text-blue-300">{destName.replace(/^All of /, "")}</em></> : <>Find your <em className="italic text-blue-300">stay</em></>}
          </h1>
          <p className="mt-2 max-w-xl text-[15px] text-white/75 md:mt-3 md:text-base">
            Hand-picked, fully furnished homes<span className="hidden sm:inline"> with professional cleaning and a host on call 24/7</span>. Live availability and secure checkout.
          </p>
        </div>
      </header>

      {/* Search: full bar on desktop, summary pill that expands on phones */}
      <div className="relative z-20 mx-auto -mt-10 max-w-7xl px-4 md:-mt-14">
        <div className="rounded-3xl bg-white p-2 shadow-[0_20px_60px_-20px_rgba(15,23,42,0.35)] ring-1 ring-slate-900/5">
          <button
            type="button"
            onClick={() => setSearchOpen((o) => !o)}
            aria-expanded={searchOpen}
            aria-controls="stays-search"
            className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left lg:hidden"
          >
            <Search className="h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-slate-900">{summary[0]}</span>
              <span className="block truncate text-[13px] text-slate-500">{summary[1]} · {summary[2]}</span>
            </span>
            <span className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700">{searchOpen ? "Close" : "Edit"}</span>
          </button>
          <div id="stays-search" className={`${searchOpen ? "block border-t border-slate-100 p-2 pt-3" : "hidden"} lg:block lg:border-0 lg:p-0`}>
            <StaySearchForm key={`${dest}|${start}|${end}|${guests}`} initial={{ dest, start, end, guests }} onSubmit={onSearch} />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4">
        {/* Toolbar */}
        <div className="mt-6 flex flex-col gap-3 md:mt-8 md:flex-row md:items-center md:justify-between md:gap-4">
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0" role="group" aria-label="Bedrooms">
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> Bedrooms
            </span>
            {BEDROOM_OPTIONS.map((o) => (
              <button
                key={o.label}
                type="button"
                aria-pressed={beds === o.value}
                onClick={() => {
                  update({ beds: o.value });
                  track("filter", { filter: "bedrooms", value: o.label });
                }}
                className={`h-10 min-w-[3rem] shrink-0 rounded-full border px-4 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  beds === o.value ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-900"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-4 md:justify-end">
            <p className="text-sm text-slate-600" aria-live="polite">
              {loading ? "Loading stays…" : listings.status === "error" && !listings.data ? null : (
                <>
                  <strong className="font-semibold text-slate-900">{results.length}</strong> stay{results.length === 1 ? "" : "s"}
                  {hasDates && <> free for {formatRange(start, end)} · {nightsBetween(start, end)} night{nightsBetween(start, end) > 1 ? "s" : ""}</>}
                </>
              )}
            </p>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <span className="sr-only md:not-sr-only">Sort</span>
              <select
                value={sort}
                onChange={(e) => update({ sort: e.target.value })}
                className="h-10 rounded-full border border-slate-300 bg-white pl-4 pr-9 text-sm font-medium text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {filtersActive && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {dest && <Chip label={destName} onRemove={() => update({ dest: "" })} />}
            {hasDates && <Chip label={formatRange(start, end)} onRemove={() => update({ start: "", end: "" })} />}
            {guests > 1 && <Chip label={`${guests} guests`} onRemove={() => update({ guests: "" })} />}
            {beds && <Chip label={beds === "0" ? "Studio" : `${BEDROOM_OPTIONS.find((b) => b.value === beds)?.label} bedrooms`} onRemove={() => update({ beds: "" })} />}
            <button type="button" onClick={clearAll} className="ml-1 text-sm font-semibold text-blue-700 underline-offset-4 hover:underline">
              Clear all
            </button>
          </div>
        )}

        {/* Results */}
        <section aria-label="Stays" aria-busy={loading || refreshing} className="mt-6 md:mt-8">
          {listings.status === "error" && !listings.data ? (
            <EmptyState
              title="We couldn't load our stays just now"
              body="This is usually brief. Try again, or message us and we'll send you available options straight away."
              action={
                <button type="button" onClick={() => setRetry((r) => r + 1)} className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700">
                  <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
                </button>
              }
            />
          ) : loading ? (
            <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => <StayCardSkeleton key={i} />)}
            </div>
          ) : results.length === 0 ? (
            <EmptyState
              title={hasDates ? "Nothing free for those dates" : "No stays match these filters"}
              body={
                hasDates
                  ? "Try moving your dates by a day or two, or choose another area. Our team can also check upcoming openings for you."
                  : "Try removing a filter or choosing another area."
              }
              action={
                <button type="button" onClick={clearAll} className="rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700">
                  Clear filters
                </button>
              }
            />
          ) : (
            <ul className={`grid gap-x-6 gap-y-10 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${refreshing ? "opacity-60" : ""}`}>
              {results.map((s, i) => (
                <li key={s.id}>
                  <StayCard stay={s} fromPrice={prices.data?.[String(s.id)]} search={carryQs} priority={i < 3} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Help */}
        <aside className="mt-16 flex flex-col items-start gap-4 rounded-3xl bg-white p-6 ring-1 ring-slate-900/5 md:flex-row md:items-center md:justify-between md:p-8">
          <div>
            <h2 className="font-display text-2xl font-medium text-slate-900 md:text-3xl">Need help choosing?</h2>
            <p className="mt-1 text-[15px] text-slate-600">Long stays, groups or special requests: message our team and we'll find the right home.</p>
          </div>
          <a
            href={WHATSAPP}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track("contact", { method: "whatsapp", location: "stays" })}
            className="inline-flex items-center gap-2 rounded-full bg-[#0b6b5f] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#095a50]"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" /> Chat on WhatsApp
          </a>
        </aside>
      </div>
    </div>
  );

  function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 py-1.5 pl-3 pr-1.5 text-sm font-medium text-blue-800">
        {label}
        <button type="button" onClick={onRemove} aria-label={`Remove ${label}`} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-blue-100">
          <X className="h-3.5 w-3.5" />
        </button>
      </span>
    );
  }

  function EmptyState({ title, body, action }: { title: string; body: string; action: React.ReactNode }) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
        <h2 className="font-display text-2xl font-medium text-slate-900">{title}</h2>
        <p className="mt-2 text-[15px] text-slate-600">{body}</p>
        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {action}
          <button type="button" onClick={() => navigate("/#contact")} className="text-sm font-semibold text-blue-700 underline-offset-4 hover:underline">
            Contact our team
          </button>
        </div>
      </div>
    );
  }
}
