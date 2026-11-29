import type { CalendarDay } from "./api";
import { addDays, nightsBetween } from "./dates";

/** Validates a stay against the calendar. Returns a guest-readable problem, or null if bookable. */
export function stayProblem(byDate: Map<string, CalendarDay>, start: string, end: string, minNights: number, maxNights: number): string | null {
  const first = byDate.get(start);
  if (!first || !first.available) return "Check-in date is not available.";
  if (first.closedOnArrival) return "Check-in isn't possible on that day.";
  const nights = nightsBetween(start, end);
  const min = Math.max(minNights || 1, first.minStay || 1);
  if (nights < min) return `Minimum stay from this date is ${min} nights.`;
  if (maxNights && nights > maxNights) return `Maximum stay is ${maxNights} nights.`;
  for (let d = start; d < end; d = addDays(d, 1)) {
    if (!byDate.get(d)?.available) return "Some nights in this range are already booked.";
  }
  if (byDate.get(end)?.closedOnDeparture) return "Check-out isn't possible on that day.";
  return null;
}

