import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CalendarDay } from "../../lib/stays/api";
import { addDays, fromISO, nightsBetween, toISO, todayISO } from "../../lib/stays/dates";

interface Props {
  days: CalendarDay[];
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
  minNights: number;
  maxNights: number;
  /** Months shown side by side (1 on phones, 2 on desktop). */
  months?: 1 | 2;
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

export default function AvailabilityCalendar({ days, start, end, onChange, minNights, maxNights, months = 2 }: Props) {
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const today = todayISO();
  const lastDate = days.length ? days[days.length - 1].date : today;
  // Open on the month of the chosen check-in, or else the first month with a free night.
  const [offset, setOffset] = useState(() => {
    const anchor = start || days.find((d) => d.available && d.date >= today)?.date;
    if (!anchor) return 0;
    const s = fromISO(anchor);
    const t = fromISO(today);
    return Math.max(0, (s.getFullYear() - t.getFullYear()) * 12 + s.getMonth() - t.getMonth());
  });
  const [hover, setHover] = useState("");

  const maxOffset = (() => {
    const l = fromISO(lastDate);
    const t = fromISO(today);
    return Math.max(0, (l.getFullYear() - t.getFullYear()) * 12 + l.getMonth() - t.getMonth() - (months - 1));
  })();

  // While choosing check-out, the latest possible check-out is the first booked night after check-in.
  const choosingEnd = !!start && !end;
  const lastCheckout = useMemo(() => {
    if (!choosingEnd) return "";
    let d = start;
    while (byDate.get(d)?.available && d <= lastDate) d = addDays(d, 1);
    return d;
  }, [choosingEnd, start, byDate, lastDate]);
  const minStay = choosingEnd ? Math.max(minNights || 1, byDate.get(start)?.minStay || 1) : 1;

  // A check-in day must be free and start enough free nights to meet the minimum stay.
  const canCheckIn = (date: string) => {
    const d = byDate.get(date);
    if (!d || !d.available || d.closedOnArrival || date < today) return false;
    const need = Math.max(minNights || 1, d.minStay || 1);
    for (let i = 1; i < need; i++) {
      if (!byDate.get(addDays(date, i))?.available) return false;
    }
    return true;
  };
  const canCheckOut = (date: string) =>
    choosingEnd &&
    date > start &&
    date <= lastCheckout &&
    nightsBetween(start, date) >= minStay &&
    (!maxNights || nightsBetween(start, date) <= maxNights) &&
    !byDate.get(date)?.closedOnDeparture;

  const pick = (date: string) => {
    if (choosingEnd && date === start) return onChange("", "");
    if (choosingEnd && canCheckOut(date)) return onChange(start, date);
    if (canCheckIn(date)) return onChange(date, "");
  };

  const rangeEnd = end || (choosingEnd && hover && canCheckOut(hover) ? hover : "");

  const renderMonth = (m: number) => {
    const base = fromISO(today);
    const first = new Date(base.getFullYear(), base.getMonth() + offset + m, 1);
    const title = first.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    const lead = (first.getDay() + 6) % 7;
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const cells: (string | null)[] = [...Array(lead).fill(null)];
    for (let i = 1; i <= count; i++) cells.push(toISO(new Date(first.getFullYear(), first.getMonth(), i)));

    return (
      <div key={m} className="min-w-0 flex-1">
        <h3 className="mb-3 text-center text-sm font-semibold text-slate-900">{title}</h3>
        <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500" aria-hidden="true">
          {WEEKDAYS.map((w) => <span key={w} className="pb-2">{w}</span>)}
        </div>
        <div className="grid grid-cols-7" role="group" aria-label={title}>
          {cells.map((date, i) => {
            if (!date) return <span key={`e${i}`} />;
            const info = byDate.get(date);
            // While choosing check-out, only valid check-out days (or an earlier check-in) are clickable.
            const selectable = choosingEnd ? canCheckOut(date) || (date < start && canCheckIn(date)) || date === start : canCheckIn(date);
            const isStart = date === start;
            const isEnd = date === rangeEnd;
            const inRange = start && rangeEnd && date > start && date < rangeEnd;
            const booked = date >= today && info && !info.available;
            const label = `${fromISO(date).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}${
              isStart ? ", check-in" : isEnd ? ", check-out" : ""
            }${booked && !(choosingEnd && canCheckOut(date)) ? ", unavailable" : ""}`;

            return (
              <div
                key={date}
                className={`relative flex h-11 items-center justify-center ${inRange ? "bg-blue-50" : ""} ${
                  isStart && rangeEnd ? "bg-gradient-to-r from-transparent from-50% to-blue-50 to-50%" : ""
                } ${isEnd && start ? "bg-gradient-to-l from-transparent from-50% to-blue-50 to-50%" : ""}`}
              >
                <button
                  type="button"
                  disabled={!selectable}
                  onClick={() => pick(date)}
                  onMouseEnter={() => setHover(date)}
                  onFocus={() => setHover(date)}
                  aria-label={label}
                  aria-pressed={isStart || isEnd}
                  className={`relative flex h-10 w-10 items-center justify-center rounded-full text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isStart || isEnd
                      ? "bg-slate-900 font-semibold text-white"
                      : inRange
                        ? "font-medium text-slate-900"
                        : selectable
                        ? "font-medium text-slate-900 hover:ring-1 hover:ring-slate-900"
                        : booked
                          ? "cursor-not-allowed text-slate-300 line-through"
                          : "cursor-not-allowed text-slate-300"
                  }`}
                >
                  {fromISO(date).getDate()}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div>
      <div className="relative">
        <button
          type="button"
          onClick={() => setOffset((o) => Math.max(0, o - 1))}
          disabled={offset === 0}
          aria-label="Previous month"
          className="absolute left-0 top-0 flex h-8 w-8 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-25"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setOffset((o) => Math.min(maxOffset, o + 1))}
          disabled={offset >= maxOffset}
          aria-label="Next month"
          className="absolute right-0 top-0 flex h-8 w-8 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-25"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <div className="flex gap-8" onMouseLeave={() => setHover("")}>
          {Array.from({ length: months }, (_, m) => renderMonth(m))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span aria-live="polite">
          {choosingEnd ? `Select check-out · minimum ${minStay} night${minStay > 1 ? "s" : ""}` : start && end ? "" : "Select check-in"}
        </span>
        {(start || end) && (
          <button type="button" onClick={() => onChange("", "")} className="font-semibold text-slate-900 underline underline-offset-4">
            Clear dates
          </button>
        )}
      </div>
    </div>
  );
}
