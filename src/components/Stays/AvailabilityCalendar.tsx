import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type CalendarDay, addDays, formatMoney, fromISO, nightsBetween, toISO } from "../lib/hostaway";

type Props = {
  days: CalendarDay[];
  start: string | null;
  end: string | null;
  onChange: (start: string | null, end: string | null) => void;
  currency: string;
  defaultMinStay?: number | null;
  /** Hide the booked/price legend (used as a plain date picker in search). */
  plain?: boolean;
  /** Always show a single month (e.g. inside a narrow panel). */
  singleMonth?: boolean;
};

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

export default function AvailabilityCalendar({ days, start, end, onChange, currency, defaultMinStay, plain, singleMonth }: Props) {
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const today = toISO(new Date());
  const first = days[0]?.date ?? today;
  const last = days[days.length - 1]?.date ?? today;

  const monthKey = (s: string) => s.slice(0, 7);
  // Open on the chosen check-in's month; otherwise skip the current month when under a week of it is left.
  const [month, setMonth] = useState(() => {
    if (start) return monthKey(start);
    const from = first > today ? first : today;
    const d = fromISO(from);
    const left = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() + 1;
    if (left >= 7) return monthKey(from);
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    return toISO(next).slice(0, 7) <= monthKey(last) ? toISO(next).slice(0, 7) : monthKey(from);
  });
  const shiftMonth = (m: string, n: number) => {
    const d = fromISO(`${m}-01`);
    d.setMonth(d.getMonth() + n);
    return toISO(d).slice(0, 7);
  };
  const canPrev = month > monthKey(first);
  const canNext = shiftMonth(month, 1) < monthKey(last) || shiftMonth(month, 1) === monthKey(last);

  const minStayFor = (s: string) => byDate.get(s)?.minStay || defaultMinStay || 1;

  const canCheckIn = (s: string) => {
    const d = byDate.get(s);
    return !!d && d.available && !d.noArrival && s >= today;
  };

  // Valid check-outs for the chosen check-in: every night in between must be free;
  // the check-out day itself may be booked (someone else arrives that day).
  const validCheckouts = useMemo(() => {
    const set = new Set<string>();
    if (!start || end) return set;
    const min = minStayFor(start);
    let cursor = start;
    for (let n = 1; n <= 365; n++) {
      const night = byDate.get(cursor);
      if (!night || !night.available) break;
      cursor = addDays(cursor, 1);
      const out = byDate.get(cursor);
      if (!out) break;
      if (n >= min && !out.noDeparture) set.add(cursor);
    }
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, end, byDate]);

  const pick = (s: string) => {
    if (start && !end && validCheckouts.has(s)) return onChange(start, s);
    if (canCheckIn(s)) return onChange(s, null);
  };

  const hint = !start
    ? "Select your check-in date"
    : !end
      ? `Select check-out · minimum ${minStayFor(start)} ${minStayFor(start) === 1 ? "night" : "nights"}`
      : `${nightsBetween(start, end)} ${nightsBetween(start, end) === 1 ? "night" : "nights"} selected`;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-gray-700" aria-live="polite">
          {hint}
        </p>
        <div className="flex gap-1">
          <NavBtn label="Previous month" disabled={!canPrev} onClick={() => setMonth((m) => shiftMonth(m, -1))}>
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </NavBtn>
          <NavBtn label="Next month" disabled={!canNext} onClick={() => setMonth((m) => shiftMonth(m, 1))}>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </NavBtn>
        </div>
      </div>

      <div className={`grid gap-8 ${singleMonth ? "" : "md:grid-cols-2"}`}>
        {[month, shiftMonth(month, 1)].map((m, i) => (
          <Month
            key={m}
            month={m}
            className={i === 1 ? (singleMonth ? "hidden" : "hidden md:block") : ""}
            render={(s) => {
              const d = byDate.get(s);
              const past = s < today;
              const inRange = !!(start && end && s > start && s < end);
              const isStart = s === start;
              const isEnd = s === end;
              const selectingEnd = !!start && !end;
              const enabled = selectingEnd ? validCheckouts.has(s) || canCheckIn(s) : canCheckIn(s);
              const muted = selectingEnd && !validCheckouts.has(s) && s !== start;
              const unavailable = !d || !d.available || past;
              const label = fromISO(s).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
              const status = isStart ? "check-in" : isEnd ? "check-out" : enabled ? "available" : "unavailable";

              return (
                <button
                  type="button"
                  disabled={!enabled}
                  onClick={() => pick(s)}
                  aria-label={`${label}, ${status}${d?.price && enabled ? `, ${formatMoney(d.price, currency)}` : ""}`}
                  aria-pressed={isStart || isEnd}
                  className={[
                    "relative flex h-11 w-full flex-col items-center justify-center text-sm tabular-nums transition-colors md:h-12",
                    isStart || isEnd
                      ? "z-10 rounded-full bg-slate-900 font-semibold text-white"
                      : inRange
                        ? "bg-slate-100 text-gray-900"
                        : enabled
                          ? `rounded-full font-medium hover:ring-1 hover:ring-slate-900 ${muted ? "text-gray-400" : "text-gray-900"}`
                          : "cursor-default text-gray-300",
                    unavailable && !isEnd && !(selectingEnd && validCheckouts.has(s)) ? "line-through decoration-gray-300" : "",
                  ].join(" ")}
                >
                  <span>{fromISO(s).getDate()}</span>
                  {d?.price && enabled && !isStart && !isEnd && !muted ? (
                    <span className="hidden text-[0.6rem] font-normal leading-none text-gray-500 md:block">
                      {Math.round(d.price)}
                    </span>
                  ) : null}
                </button>
              );
            }}
          />
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-500">
        <span className={`inline-flex items-center gap-3 ${plain ? "invisible" : ""}`}>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-slate-900" aria-hidden /> Selected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-gray-300 line-through" aria-hidden>
              14
            </span>{" "}
            Booked
          </span>
          <span className="hidden md:inline">Prices per night in {currency}</span>
        </span>
        {(start || end) && (
          <button type="button" onClick={() => onChange(null, null)} className="font-semibold text-gray-900 underline underline-offset-4">
            Clear dates
          </button>
        )}
      </div>
    </div>
  );
}

function Month({ month, render, className = "" }: { month: string; render: (iso: string) => React.ReactNode; className?: string }) {
  const firstDay = fromISO(`${month}-01`);
  const offset = (firstDay.getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(firstDay.getFullYear(), firstDay.getMonth() + 1, 0).getDate();
  const title = firstDay.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  return (
    <div className={className}>
      <p className="mb-2 text-center font-semibold text-gray-900">{title}</p>
      <div className="grid grid-cols-7 text-center text-[0.7rem] font-semibold uppercase tracking-wide text-gray-400" aria-hidden>
        {WEEKDAYS.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1" role="group" aria-label={title}>
        {Array.from({ length: offset }, (_, i) => (
          <span key={`pad-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const iso = `${month}-${String(i + 1).padStart(2, "0")}`;
          return <div key={iso}>{render(iso)}</div>;
        })}
      </div>
    </div>
  );
}

function NavBtn({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-9 w-9 place-items-center rounded-full border border-gray-300 text-gray-800 hover:border-gray-600 disabled:opacity-30 disabled:hover:border-gray-300"
    >
      {children}
    </button>
  );
}
