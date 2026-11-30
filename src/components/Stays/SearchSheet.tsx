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
  const [step, setStep] = useState<SheetSection>(focus);
  const set = (patch: Partial<StayFilters>) => setDraft((d) => ({ ...d, ...patch }));
  const days = useMemo(() => openCalendar(), []);
  const count = useMemo(() => filterListings(listings, draft).length, [listings, draft]);
  const perCity = useMemo(() => {
    const m = new Map<string, number>();
    listings.forEach((l) => l.city && m.set(l.city, (m.get(l.city) ?? 0) + 1));
    return m;
  }, [listings]);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, [onClose]);

  const nights = draft.start && draft.end ? nightsBetween(draft.start, draft.end) : 0;
  const whereValue = draft.q.trim() || draft.city || "Anywhere";
  const whenValue = nights ? `${formatShortDate(draft.start)} – ${formatShortDate(draft.end)}` : "Add dates";
  const whoValue =
    draft.guests > 1 || draft.bedrooms
      ? [draft.guests > 1 ? `${draft.guests} guests` : null, draft.bedrooms ? BEDROOM_OPTIONS.find((o) => o.value === draft.bedrooms)?.label + (draft.bedrooms === "0" ? "" : " bed") : null]
          .filter(Boolean)
          .join(" · ")
      : "Add guests";

  return (
    <>
      {/* Header */}
      <div className="relative shrink-0 px-5 pb-2 pt-2.5 md:pt-4">
        <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-gray-300 md:hidden" aria-hidden />
        <div className="flex items-center justify-between">
          <h2 id="search-sheet-title" className="text-base font-semibold tracking-tight text-gray-900">
            Find your stay
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full border border-gray-200 text-gray-700 hover:bg-gray-50">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      {/* Steps */}
      <div ref={panelRef} tabIndex={-1} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain bg-gray-50/80 px-3.5 py-3 outline-none">
        <Step title="Where to?" label="Where" value={whereValue} open={step === "where"} onOpen={() => setStep("where")}>
          <label className="relative block">
            <span className="sr-only">Search by name or area</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden />
            <input
              type="search"
              enterKeyHint="search"
              value={draft.q}
              onChange={(e) => set({ q: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && setStep("when")}
              placeholder="Search a building or home"
              className="h-12 w-full rounded-2xl border border-transparent bg-gray-100 pl-11 pr-3 text-[15px] text-gray-900 placeholder:text-gray-500 transition focus:border-gray-300 focus:bg-white focus:outline-none focus-visible:outline-none"
            />
          </label>
          {cities.length > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {["", ...cities].map((c) => {
                const active = draft.city === c;
                const n = c ? perCity.get(c) ?? 0 : listings.length;
                return (
                  <button
                    key={c || "any"}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      set({ city: c });
                      setStep("when");
                    }}
                    className={`rounded-2xl border px-3.5 py-3 text-left transition-colors ${
                      active ? "border-slate-900 bg-slate-900 text-white" : "border-gray-200 bg-white text-gray-900 hover:border-gray-400"
                    }`}
                  >
                    <span className="block text-sm font-semibold">{c || "Anywhere"}</span>
                    <span className={`block text-xs ${active ? "text-white/70" : "text-gray-500"}`}>
                      {n} {n === 1 ? "home" : "homes"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </Step>

        <Step title="When's your trip?" label="When" value={whenValue} open={step === "when"} onOpen={() => setStep("when")}>
          <AvailabilityCalendar
            days={days}
            start={draft.start || null}
            end={draft.end || null}
            currency="AED"
            plain
            singleMonth
            onChange={(s, e) => {
              set({ start: s ?? "", end: e ?? "" });
              if (s && e) setTimeout(() => setStep("who"), 250);
            }}
          />
        </Step>

        <Step title="Who's coming?" label="Who" value={whoValue} open={step === "who"} onOpen={() => setStep("who")}>
          <div className="flex items-center justify-between py-1">
            <div>
              <p className="text-[15px] font-medium text-gray-900">Guests</p>
              <p className="text-xs text-gray-500">Adults and children</p>
            </div>
            <GuestStepper value={draft.guests} max={16} onChange={(g) => set({ guests: g })} />
          </div>
          <div className="mt-4 border-t border-gray-100 pt-4">
            <p className="mb-2.5 text-[15px] font-medium text-gray-900">Bedrooms</p>
            <div className="grid grid-cols-5 gap-1.5">
              {BEDROOM_OPTIONS.map((o) => (
                <button
                  key={o.label}
                  type="button"
                  aria-pressed={draft.bedrooms === o.value}
                  onClick={() => set({ bedrooms: o.value })}
                  className={`h-10 rounded-xl border text-[13px] font-medium transition-colors ${
                    draft.bedrooms === o.value ? "border-slate-900 bg-slate-900 text-white" : "border-gray-200 bg-white text-gray-800 hover:border-gray-400"
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </Step>
      </div>

      {/* Footer */}
      <div className="flex shrink-0 items-center justify-between gap-4 border-t border-gray-100 bg-white px-5 py-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <button
          type="button"
          onClick={() => {
            setDraft({ ...EMPTY_FILTERS });
            setStep("where");
          }}
          className="text-sm font-semibold text-gray-900 underline underline-offset-4"
        >
          Clear all
        </button>
        <button
          type="button"
          onClick={() => onApply(draft)}
          className="inline-flex h-12 items-center gap-2 rounded-2xl bg-slate-900 px-6 text-[15px] font-semibold text-white shadow-lg shadow-slate-900/20 transition-colors hover:bg-slate-800"
        >
          <Search className="h-4 w-4" aria-hidden />
          {count === 0 ? "No homes match" : `Show ${count} ${count === 1 ? "home" : "homes"}`}
        </button>
      </div>
    </>
  );
}

/** One step of the search: a one-line summary when closed, the full control when open. */
function Step({
  title,
  label,
  value,
  open,
  onOpen,
  children,
}: {
  title: string;
  label: string;
  value: string;
  open: boolean;
  onOpen: () => void;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  if (!open) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="flex h-14 w-full items-center justify-between gap-3 rounded-2xl bg-white px-5 text-left shadow-[0_1px_3px_rgba(15,23,42,0.06)] ring-1 ring-gray-900/5 transition hover:ring-gray-900/15"
      >
        <span className="text-sm text-gray-500">{label}</span>
        <span className="truncate text-sm font-semibold text-gray-900">{value}</span>
      </button>
    );
  }
  return (
    <motion.section
      layout={!reduce}
      initial={reduce ? false : { opacity: 0.6 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      aria-label={label}
      className="rounded-3xl bg-white p-5 shadow-[0_8px_30px_-12px_rgba(15,23,42,0.18)] ring-1 ring-gray-900/5"
    >
      <h3 className="mb-4 font-display text-[1.65rem] font-semibold leading-tight text-gray-900">{title}</h3>
      {children}
    </motion.section>
  );
}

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
