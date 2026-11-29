import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BedDouble, Bath, Users, ChevronLeft, ChevronRight, MapPin, ImageOff } from "lucide-react";
import type { StaySummary } from "../../lib/stays/api";
import { areaLabel, bedroomsLabel, displayName, formatMoney, stayPath } from "../../lib/stays/areas";
import { track } from "../../lib/stays/analytics";

interface Props {
  stay: StaySummary;
  fromPrice?: number;
  /** Query string (dates, guests) carried over to the property page. */
  search?: string;
  /** Load the first photo eagerly (first row of results). */
  priority?: boolean;
  compact?: boolean;
}

export default function StayCard({ stay, fromPrice, search = "", priority = false, compact = false }: Props) {
  const name = displayName(stay.name);
  const href = `${stayPath(stay)}${search}`;
  const photos = stay.images.slice(0, 5);
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  const go = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    const next = Math.max(0, Math.min(photos.length - 1, index + dir));
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };

  const onScroll = () => {
    const el = trackRef.current;
    if (el) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  const onOpen = () => track("select_item", { item_id: stay.id, item_name: name });

  return (
    <article className="group relative flex flex-col">
      <div className="relative overflow-hidden rounded-2xl bg-slate-100 aspect-[4/3]">
        {photos.length > 0 ? (
          <div
            ref={trackRef}
            onScroll={onScroll}
            tabIndex={photos.length > 1 ? 0 : -1}
            role="group"
            aria-label={`Photos of ${name}${photos.length > 1 ? ", use arrow keys to browse" : ""}`}
            className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-blue-600"
          >
            {photos.map((img, i) => (
              <Link
                key={`${i}-${img.url}`}
                to={href}
                onClick={onOpen}
                tabIndex={-1}
                aria-hidden="true"
                className="block h-full w-full shrink-0 snap-center"
              >
                <img
                  src={img.url}
                  alt=""
                  loading={priority && i === 0 ? "eager" : "lazy"}
                  fetchPriority={priority && i === 0 ? "high" : "auto"}
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
                />
              </Link>
            ))}
          </div>
        ) : (
          <Link to={href} onClick={onOpen} tabIndex={-1} aria-hidden="true" className="flex h-full items-center justify-center text-slate-400">
            <ImageOff className="h-8 w-8" />
          </Link>
        )}

        {photos.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              disabled={index === 0}
              aria-label={`Previous photo of ${name}`}
              className="absolute left-3 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-slate-900 shadow-md transition hover:scale-105 focus-visible:flex disabled:opacity-0 md:group-hover:flex"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              disabled={index === photos.length - 1}
              aria-label={`Next photo of ${name}`}
              className="absolute right-3 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-slate-900 shadow-md transition hover:scale-105 focus-visible:flex disabled:opacity-0 md:group-hover:flex"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div aria-hidden="true" className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
              {photos.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full bg-white shadow transition-all ${i === index ? "w-4 opacity-100" : "w-1.5 opacity-60"}`} />
              ))}
            </div>
          </>
        )}

        <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-800 shadow-sm">
          <MapPin className="h-3 w-3 text-blue-600" aria-hidden="true" />
          {areaLabel(stay)}
        </span>
      </div>

      <div className={`flex flex-1 flex-col ${compact ? "pt-3" : "pt-4"}`}>
        <h3 className={`font-semibold leading-snug text-slate-900 ${compact ? "text-[15px]" : "text-base md:text-[17px]"}`}>
          <Link to={href} onClick={onOpen} className="line-clamp-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 hover:text-blue-700">
            {name}
          </Link>
        </h3>

        <ul className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-600">
          <li className="inline-flex items-center gap-1.5">
            <BedDouble className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {bedroomsLabel(stay.bedrooms)}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <Bath className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {stay.bathrooms} bath{stay.bathrooms === 1 ? "" : "s"}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            Up to {stay.guests}
          </li>
        </ul>

        <p className="mt-auto pt-3 text-[15px] text-slate-900">
          {fromPrice ? (
            <>
              <span className="text-slate-500">from </span>
              <strong className="font-semibold">{formatMoney(fromPrice, stay.currency)}</strong>
              <span className="text-slate-500"> / night</span>
            </>
          ) : (
            <span className="text-slate-500">See prices for your dates</span>
          )}
        </p>
      </div>
    </article>
  );
}

export function StayCardSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">
      <div className="aspect-[4/3] rounded-2xl bg-slate-200" />
      <div className="mt-4 h-4 w-4/5 rounded bg-slate-200" />
      <div className="mt-2 h-4 w-3/5 rounded bg-slate-200" />
      <div className="mt-4 h-4 w-2/5 rounded bg-slate-200" />
    </div>
  );
}
