// Date helpers that work on plain "YYYY-MM-DD" strings in local time (no timezone drift).

export const toISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const fromISO = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const todayISO = () => toISO(new Date());

export const addDays = (s: string, n: number) => {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

export const nightsBetween = (start: string, end: string) =>
  Math.round((fromISO(end).getTime() - fromISO(start).getTime()) / 86_400_000);

export const isValidISO = (s: string | null | undefined): s is string =>
  !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(fromISO(s)) === s;

export const formatShort = (s: string) =>
  fromISO(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export const formatLong = (s: string) =>
  fromISO(s).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

export const formatRange = (start: string, end: string) => {
  const a = fromISO(start);
  const b = fromISO(end);
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
    return `${a.getDate()}–${b.getDate()} ${b.toLocaleDateString("en-GB", { month: "short" })}`;
  }
  return `${formatShort(start)} – ${formatShort(end)}`;
};
