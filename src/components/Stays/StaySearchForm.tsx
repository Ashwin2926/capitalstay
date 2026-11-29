import { useEffect, useRef, useState } from "react";
import { MapPin, Search, Minus, Plus, Check } from "lucide-react";
import { DESTINATIONS } from "../../lib/stays/areas";
import { addDays, formatLong, nightsBetween, todayISO } from "../../lib/stays/dates";

export interface SearchValues {
  dest: string;
  start: string;
  end: string;
  guests: number;
}

interface Props {
  initial: SearchValues;
  onSubmit: (v: SearchValues) => void;
  /** "bar" = one row on desktop (Stays page), stacked on phones. */
  submitLabel?: string;
}

const fieldBox =
  "relative rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 transition hover:bg-white focus-within:ring-2 focus-within:ring-blue-600 lg:rounded-full lg:border-0 lg:bg-transparent lg:py-2.5 lg:pl-6 lg:hover:bg-slate-100";
const fieldLabel = "block text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500";

export default function StaySearchForm({ initial, onSubmit, submitLabel = "Search" }: Props) {
  const [v, setV] = useState<SearchValues>(initial);
  const [destOpen, setDestOpen] = useState(false);
  const destRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!destOpen) return;
    const onDown = (e: MouseEvent) => {
      if (destRef.current && !destRef.current.contains(e.target as Node)) setDestOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDestOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [destOpen]);

  const invalid = !!(v.start && v.end && v.end <= v.start);
  const nights = v.start && v.end && !invalid ? nightsBetween(v.start, v.end) : 0;
  const destText = DESTINATIONS.find((d) => d.value === v.dest)?.label ?? "Any destination";

  const openPicker = (el: HTMLInputElement | null) => {
    if (!el) return;
    el.focus();
    try {
      el.showPicker?.();
    } catch {
      /* older browsers open on focus */
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (v.start && !v.end) return openPicker(endRef.current);
    if (!v.start && v.end) return openPicker(startRef.current);
    if (invalid) return;
    onSubmit(v);
  };

  return (
    <form onSubmit={submit} role="search" aria-label="Search stays">
      <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center lg:gap-0">
        <div ref={destRef} className="relative col-span-2 lg:flex-[1.3]">
          <button
            type="button"
            onClick={() => setDestOpen((o) => !o)}
            aria-haspopup="listbox"
            aria-expanded={destOpen}
            className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 lg:rounded-full lg:border-0 lg:bg-transparent lg:py-2.5 lg:pl-6 lg:hover:bg-slate-100"
          >
            <MapPin className="h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
            <span className="min-w-0">
              <span className={fieldLabel}>Where</span>
              <span className={`block truncate text-[15px] font-medium ${v.dest ? "text-slate-900" : "text-slate-500"}`}>{destText}</span>
            </span>
          </button>
          {destOpen && (
            <ul
              role="listbox"
              aria-label="Destination"
              className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-[60vh] overflow-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl lg:min-w-[280px]"
            >
              {[{ value: "", label: "Any destination", group: "City" as const }, ...DESTINATIONS].map((d, i, arr) => (
                <li key={d.value || "any"} role="option" aria-selected={v.dest === d.value}>
                  {i > 0 && arr[i - 1].group !== d.group && (
                    <p className="px-4 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Dubai neighbourhoods</p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setV((s) => ({ ...s, dest: d.value }));
                      setDestOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-left text-sm font-medium transition hover:bg-slate-50 ${v.dest === d.value ? "text-blue-700" : "text-slate-700"}`}
                  >
                    {d.label}
                    {v.dest === d.value && <Check className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <span aria-hidden="true" className="hidden h-8 w-px bg-slate-200 lg:block" />

        <div className={`${fieldBox} ${invalid ? "!border-red-300 !bg-red-50" : ""} lg:flex-1`}>
          <label htmlFor="stays-check-in" className={fieldLabel}>Check-in</label>
          <span className={`block truncate text-[15px] font-medium ${v.start ? "text-slate-900" : "text-slate-500"}`}>
            {v.start ? formatLong(v.start).replace(/ \d{4}$/, "") : "Add date"}
          </span>
          <input
            ref={startRef}
            id="stays-check-in"
            type="date"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            min={todayISO()}
            value={v.start}
            onClick={(e) => openPicker(e.currentTarget)}
            onChange={(e) => {
              const start = e.target.value;
              setV((s) => ({ ...s, start, end: s.end && s.end > start ? s.end : start ? addDays(start, 1) : "" }));
            }}
          />
        </div>

        <span aria-hidden="true" className="hidden h-8 w-px bg-slate-200 lg:block" />

        <div className={`${fieldBox} ${invalid ? "!border-red-300 !bg-red-50" : ""} lg:flex-1`}>
          <label htmlFor="stays-check-out" className={fieldLabel}>
            Check-out
            {nights > 0 && <span className="normal-case tracking-normal text-blue-600"> · {nights} night{nights > 1 ? "s" : ""}</span>}
          </label>
          <span className={`block truncate text-[15px] font-medium ${v.end ? "text-slate-900" : "text-slate-500"}`}>
            {v.end ? formatLong(v.end).replace(/ \d{4}$/, "") : "Add date"}
          </span>
          <input
            ref={endRef}
            id="stays-check-out"
            type="date"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            min={v.start ? addDays(v.start, 1) : addDays(todayISO(), 1)}
            value={v.end}
            onClick={(e) => openPicker(e.currentTarget)}
            onChange={(e) => setV((s) => ({ ...s, end: e.target.value }))}
          />
        </div>

        <span aria-hidden="true" className="hidden h-8 w-px bg-slate-200 lg:block" />

        <div className="col-span-2 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 lg:flex-1 lg:rounded-full lg:border-0 lg:bg-transparent lg:pl-6">
          <div>
            <span className={fieldLabel} id="stays-guests-label">Guests</span>
            <span className="block text-[15px] font-medium text-slate-900" aria-live="polite">
              {v.guests} guest{v.guests > 1 ? "s" : ""}
            </span>
          </div>
          <div className="flex items-center gap-2" role="group" aria-labelledby="stays-guests-label">
            <button
              type="button"
              onClick={() => setV((s) => ({ ...s, guests: Math.max(1, s.guests - 1) }))}
              disabled={v.guests <= 1}
              aria-label="Fewer guests"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 transition hover:border-slate-900 disabled:opacity-30"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setV((s) => ({ ...s, guests: Math.min(16, s.guests + 1) }))}
              disabled={v.guests >= 16}
              aria-label="More guests"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 transition hover:border-slate-900 disabled:opacity-30"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button
          type="submit"
          className="col-span-2 mt-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-7 py-3.5 text-sm font-semibold uppercase tracking-[0.14em] text-white shadow-lg transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 lg:ml-2 lg:mt-0 lg:rounded-full"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          {submitLabel}
        </button>
      </div>
      {invalid && <p className="mt-2 text-sm text-red-600" role="alert">Check-out must be after check-in.</p>}
    </form>
  );
}
