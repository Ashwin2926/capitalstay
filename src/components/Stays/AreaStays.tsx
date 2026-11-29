import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { staysApi } from "../../lib/stays/api";
import { DESTINATIONS, matchesDestination } from "../../lib/stays/areas";
import { useAsync } from "../../lib/stays/useAsync";
import StayCard, { StayCardSkeleton } from "./StayCard";

interface Props {
  /** Destination value (city or neighbourhood). Falls back to all of Dubai, then all stays. */
  destination?: string;
  title?: string;
  max?: number;
  tone?: "light" | "muted";
}

/** A row of live Hostaway stays for a location page. Renders nothing if stays can't load. */
export default function AreaStays({ destination = "", title, max = 3, tone = "muted" }: Props) {
  const listings = useAsync("listings-all", (signal) => staysApi.listings({}, signal));
  const prices = useAsync("prices", (signal) => staysApi.prices(signal).then((r) => r.prices));

  if (listings.status === "error") return null;

  const all = listings.data ?? [];
  let dest = destination;
  let picks = all.filter((s) => matchesDestination(s, dest));
  if (picks.length === 0 && dest) {
    dest = "dubai";
    picks = all.filter((s) => matchesDestination(s, dest));
  }
  if (picks.length === 0) {
    dest = "";
    picks = all;
  }
  if (listings.status === "success" && picks.length === 0) return null;

  // Too few in this neighbourhood: top up with other homes in the same city.
  let padded = false;
  if (dest === destination && dest && picks.length < max) {
    const city = picks[0]?.city;
    const extra = all.filter((s) => !picks.includes(s) && s.city === city);
    if (extra.length) {
      picks = [...picks, ...extra];
      padded = true;
    }
  }

  const label = DESTINATIONS.find((d) => d.value === dest)?.label.replace(/^All of /, "");
  const heading =
    title ?? (dest === destination && label ? (padded ? `Stays in and around ${label}` : `Stays in ${label}`) : label ? `Our stays across ${label}` : "Our stays");
  const viewAll = `/stays${dest ? `?dest=${dest}` : ""}`;

  return (
    <section className={`${tone === "muted" ? "bg-[#fafaf8]" : "bg-white"} px-4 py-14 md:py-20`} aria-labelledby="area-stays-h">
      <div className="mx-auto max-w-7xl">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-blue-700">Available to book</p>
            <h2 id="area-stays-h" className="mt-2 font-display text-3xl font-medium text-slate-900 md:text-4xl">{heading}</h2>
          </div>
          <Link to={viewAll} className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">
            View all <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <ul className="no-scrollbar -mx-4 mt-8 flex snap-x gap-5 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0">
          {listings.status === "loading"
            ? Array.from({ length: max }, (_, i) => (
                <li key={i} className="w-[78%] shrink-0 md:w-auto"><StayCardSkeleton /></li>
              ))
            : picks.slice(0, max).map((s) => (
                <li key={s.id} className="w-[78%] shrink-0 snap-start md:w-auto">
                  <StayCard stay={s} fromPrice={prices.data?.[String(s.id)]} compact />
                </li>
              ))}
        </ul>
      </div>
    </section>
  );
}
