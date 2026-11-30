import type { Listing } from "../lib/hostaway";

export type StayFilters = {
  q: string;
  city: string;
  bedrooms: string; // "" any, "0" studio, "1", "2", "3" (3+)
  guests: number;
  start: string;
  end: string;
};

export const EMPTY_FILTERS: StayFilters = { q: "", city: "", bedrooms: "", guests: 1, start: "", end: "" };

export const BEDROOM_OPTIONS = [
  { value: "", label: "Any" },
  { value: "0", label: "Studio" },
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3+" },
];

export function filterListings(listings: Listing[], f: StayFilters) {
  const needle = f.q.trim().toLowerCase();
  return listings.filter((l) => {
    if (needle && ![l.name, l.city, l.area].some((s) => s?.toLowerCase().includes(needle))) return false;
    if (f.city && l.city !== f.city) return false;
    if (f.guests > 1 && (l.guests ?? 0) < f.guests) return false;
    if (f.bedrooms !== "") {
      const b = l.bedrooms ?? 0;
      if (f.bedrooms === "3" ? b < 3 : b !== Number(f.bedrooms)) return false;
    }
    return true;
  });
}
