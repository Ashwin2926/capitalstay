import type { StaySummary } from "./api";

// Hostaway only stores the city, so each listing's neighbourhood is set here.
// New listings appear under their city until they are added to this table.
export interface Area {
  slug: string;
  label: string;
  city: "Dubai" | "Fujairah" | "Sharjah";
}

export const AREAS: Area[] = [
  { slug: "downtown-dubai", label: "Downtown Dubai", city: "Dubai" },
  { slug: "dubai-marina", label: "Dubai Marina", city: "Dubai" },
  { slug: "jbr", label: "JBR Beachfront", city: "Dubai" },
  { slug: "la-mer", label: "La Mer, Jumeirah", city: "Dubai" },
  { slug: "meydan", label: "Meydan", city: "Dubai" },
  { slug: "mbr-city", label: "MBR City", city: "Dubai" },
  { slug: "jvc", label: "Jumeirah Village Circle", city: "Dubai" },
  { slug: "dubailand", label: "Dubailand", city: "Dubai" },
  { slug: "fujairah", label: "Fujairah", city: "Fujairah" },
  { slug: "sharjah", label: "Sharjah", city: "Sharjah" },
];

export const LISTING_AREA: Record<number, string> = {
  389019: "fujairah",
  389021: "fujairah",
  389023: "fujairah",
  389032: "fujairah",
  389025: "sharjah",
  389028: "meydan",
  417170: "meydan",
  444184: "meydan",
  389031: "dubailand",
  389035: "jbr",
  401860: "downtown-dubai",
  431311: "la-mer",
  439751: "mbr-city",
  570953: "dubai-marina",
  605728: "jvc",
};

/** Destinations offered in search: whole cities first, then neighbourhoods. */
export const DESTINATIONS: { value: string; label: string; group: "City" | "Area" }[] = [
  { value: "dubai", label: "All of Dubai", group: "City" },
  { value: "fujairah", label: "Fujairah", group: "City" },
  { value: "sharjah", label: "Sharjah", group: "City" },
  ...AREAS.filter((a) => a.city === "Dubai").map((a) => ({ value: a.slug, label: a.label, group: "Area" as const })),
];

export const areaOf = (stay: Pick<StaySummary, "id" | "city">): Area | undefined => {
  const slug = LISTING_AREA[stay.id];
  return AREAS.find((a) => a.slug === slug);
};

export const areaLabel = (stay: Pick<StaySummary, "id" | "city">) => areaOf(stay)?.label ?? stay.city;

export const destinationLabel = (value: string) => DESTINATIONS.find((d) => d.value === value)?.label ?? "";

/** True when the stay is in the chosen destination (a city or a neighbourhood). */
export const matchesDestination = (stay: Pick<StaySummary, "id" | "city">, value: string) => {
  if (!value) return true;
  const area = areaOf(stay);
  if (["dubai", "fujairah", "sharjah"].includes(value)) {
    return (area?.city ?? stay.city).toLowerCase() === value;
  }
  return area?.slug === value;
};

// Location landing pages (/luxury-apartments-in-<key>) mapped to a destination.
const LOCATION_PAGE_DESTINATION: Record<string, string> = {
  "downtown-dubai": "downtown-dubai",
  "dubai-marina": "dubai-marina",
  "jumeirah-village-circle-jvc": "jvc",
  "jumeirah-lakes-towers-jlt": "dubai-marina",
  "palm-jumeirah": "jbr",
  "business-bay": "downtown-dubai",
  "dubai-international-financial-centre-difc": "downtown-dubai",
  fujairah: "fujairah",
  sharjah: "sharjah",
};
export const destinationForLocationPage = (key: string) => LOCATION_PAGE_DESTINATION[key];

/** Tidies Hostaway names for display: fixes the "Captal" typo and drops the brand prefix/suffix. */
export const displayName = (raw: string) => {
  let name = raw.replace(/\bCaptal\b/gi, "Capital").replace(/\s+/g, " ").trim();
  name = name
    .replace(/^Capital Stay\s*[|\-–—:]\s*/i, "")
    .replace(/\s*[|\-–—]\s*Capital Stay$/i, "")
    .replace(/\s*\|\s*/g, " · ")
    .replace(/\s*-\s*(?=The |Address )/g, " · ")
    .trim();
  return name || raw;
};

export const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, " ")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70);

export const stayPath = (stay: Pick<StaySummary, "id" | "name">) => `/stays/${stay.id}/${slugify(displayName(stay.name))}`;

/** "AED 1,250" for whole amounts; "AED 5,672.10" when there are fils and decimals are allowed. */
export const formatMoney = (amount: number, currency = "AED", maxFraction = 0) => {
  const fraction = maxFraction > 0 && !Number.isInteger(Math.round(amount * 100) / 100) ? maxFraction : 0;
  return `${currency} ${amount.toLocaleString("en-US", { minimumFractionDigits: fraction, maximumFractionDigits: fraction })}`;
};

export const bedroomsLabel = (n: number) => (n === 0 ? "Studio" : `${n} bedroom${n === 1 ? "" : "s"}`);

export const hourLabel = (h: number | null) => {
  if (h === null || h === undefined) return "";
  const hh = ((h + 11) % 12) + 1;
  return `${hh}:00 ${h < 12 || h === 24 ? "AM" : "PM"}`;
};
