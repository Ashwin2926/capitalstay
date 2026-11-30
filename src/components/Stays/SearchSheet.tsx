import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Search, X } from "lucide-react";
import { type CalendarDay, type Listing, addDays, formatShortDate, nightsBetween, toISO } from "../lib/hostaway";
import AvailabilityCalendar from "./AvailabilityCalendar";
import GuestStepper from "./GuestStepper";
import { BEDROOM_OPTIONS, EMPTY_FILTERS, type StayFilters, filterListings } from "./filters";

export type SheetSection = "where" | "when" | "who";

type Props = {
  open: boolean;
  focus: SheetSection;
  initial: StayFilters;
  listings: Listing[];
  cities: string[];
  onApply: (f: StayFilters) => void;
  onClose: () => void;
};

/** Every future date selectable: search doesn't know availability, each home checks its own. */
function openCalendar(): CalendarDay[] {
  const today = toISO(new Date());
  return Array.from({ length: 366 }, (_, i) => ({
    date: addDays(today, i),
    available: true,
    price: null,
    minStay: 1,
    noArrival: false,
    noDeparture: false,
  }));
}

export default function SearchSheet({ open, focus, initial, listings, cities, onApply, onClose }: Props) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[10001] flex items-end justify-center md:items-center md:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.2 }}
        >
          <button type="button" aria-label="Close search" onClick={onClose} className="absolute inset-0 cursor-default bg-slate-950/50 backdrop-blur-[2px]" />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="search-sheet-title"
            className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[1.75rem] bg-white shadow-2xl md:max-h-[88vh] md:max-w-xl md:rounded-[1.75rem]"
            initial={reduce ? false : { y: 48, opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? undefined : { y: 48, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 38 }}
          >
            <SheetBody focus={focus} initial={initial} listings={listings} cities={cities} onApply={onApply} onClose={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function SheetBody({ focus, initial, listings, cities, onApply, onClose }: Omit<Props, "open">) {
  const [draft, setDraft] = useState<StayFilters>(initial);
  const set = (patch: Partial<StayFilters>) => setDraft((d) => ({ ...d, ...patch }));
  const days = useMemo(() => openCalendar(), []);
  const count = useMemo(() => filterListings(listings, draft).length, [listings, draft]);

  const whereRef = useRef<HTMLDivElement>(null);
  const whenRef = useRef<HTMLDivElement>(null);
  const whoRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const target = { where: whereRef, when: whenRef, who: whoRef }[focus].current;
    if (focus === "where") inputRef.current?.focus({ preventScroll: true });
    else {
      target?.scrollIntoView({ block: "start" });
      target?.focus({ preventScroll: true });
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, [focus, onClose]);

  const nights = draft.start && draft.end ? nightsBetween(draft.start, draft.end) : 0;

  return (
    <>
      {/* Header */}
      <div className="relative shrink-0 border-b border-gray-100 px-5 pb-3 pt-2.5 md:pt-4">
        <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-gray-200 md:hidden" aria-hidden />
        <div className="flex items-center justify-between">
          <h2 id="search-sheet-title" className="font-display text-2xl font-semibold text-gray-900">
            Find your stay
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </div>

      {/* Sections */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-gray-50 px-4 py-4">
        <Card ref={whereRef} title="Where">
          <label className="relative block">
            <span className="sr-only">Search by name or area</span>
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden />
            <input
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              value={draft.q}
              onChange={(e) => set({ q: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && onApply(draft)}
              placeholder="Building, area or home name"
              className="h-12 w-full rounded-2xl border border-gray-200 bg-gray-50 pl-10 pr-3 text-base text-gray-900 placeholder:text-gray-400 outline-none focus:border-slate-900 focus:bg-white"
            />
          </label>
          {cities.length > 1 && (
            <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
              <Chip active={!draft.city} onClick={() => set({ city: "" })}>
                All areas
              </Chip>
              {cities.map((c) => (
                <Chip key={c} active={draft.city === c} onClick={() => set({ city: draft.city === c ? "" : c })}>
                  {c}
                </Chip>
              ))}
            </div>
          )}
        </Card>

        <Card
          ref={whenRef}
          title="When"
          aside={
            nights ? (
              <span className="text-sm font-medium text-gray-900">
                {formatShortDate(draft.start)} – {formatShortDate(draft.end)} · {nights} {nights === 1 ? "night" : "nights"}
              </span>
            ) : null
          }
        >
          <AvailabilityCalendar
            days={days}
            start={draft.start || null}
            end={draft.end || null}
            currency="AED"
            plain
            singleMonth
            onChange={(s, e) => set({ start: s ?? "", end: e ?? "" })}
          />
        </Card>

        <Card ref={whoRef} title="Who">
          <div className="flex items-center justify-between py-1">
            <div>
              <p className="font-medium text-gray-900">Guests</p>
              <p className="text-sm text-gray-500">Adults and children</p>
            </div>
            <GuestStepper value={draft.guests} max={16} onChange={(g) => set({ guests: g })} />
          </div>
          <div className="mt-4 border-t border-gray-100 pt-4">
            <p className="mb-2.5 font-medium text-gray-900">Bedrooms</p>
            <div className="grid grid-cols-5 gap-2">
              {BEDROOM_OPTIONS.map((o) => (
                <button
                  key={o.label}
                  type="button"
                  aria-pressed={draft.bedrooms === o.value}
                  onClick={() => set({ bedrooms: o.value })}
                  className={`h-11 rounded-xl border text-sm font-medium transition-colors ${
                    draft.bedrooms === o.value ? "border-slate-900 bg-slate-900 text-white" : "border-gray-200 bg-white text-gray-800 hover:border-gray-400"
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Footer */}
      <div className="flex shrink-0 items-center justify-between gap-4 border-t border-gray-100 bg-white px-5 py-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <button type="button" onClick={() => setDraft({ ...EMPTY_FILTERS })} className="text-sm font-semibold text-gray-900 underline underline-offset-4">
          Clear all
        </button>
        <button
          type="button"
          onClick={() => onApply(draft)}
          className="inline-flex h-12 items-center gap-2 rounded-2xl bg-slate-900 px-6 text-base font-semibold text-white shadow-lg shadow-slate-900/20 transition-colors hover:bg-slate-800"
        >
          <Search className="h-4 w-4" aria-hidden />
          {count === 0 ? "No homes match" : `Show ${count} ${count === 1 ? "home" : "homes"}`}
        </button>
      </div>
    </>
  );
}

const Card = ({
  title,
  aside,
  children,
  ref,
}: {
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  ref: React.Ref<HTMLDivElement>;
}) => (
  <section ref={ref} tabIndex={-1} className="scroll-mt-4 rounded-3xl outline-none bg-white p-4 shadow-sm ring-1 ring-gray-900/5" aria-label={title}>
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
      {aside}
    </div>
    {children}
  </section>
);

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors ${
        active ? "border-slate-900 bg-slate-900 text-white" : "border-gray-200 bg-white text-gray-800 hover:border-gray-400"
      }`}
    >
      {children}
    </button>
  );
}
