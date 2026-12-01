import { motion } from "framer-motion";
import { Helmet } from "react-helmet-async";
import MobileRail from "../ui/MobileRail";
import { useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { type Listing, getCachedListings, getListings, prefetchStays } from "../lib/hostaway";

// --- Minimalist Styled Arrow ---
const ArrowRightLong = () => (
  <svg width="34" height="10" viewBox="0 0 44 12" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M0 6H42M42 6L37 1M42 6L37 11" stroke="currentColor" strokeWidth="1.5"/>
  </svg>
);

// Copy and fallback photos per location. Locations themselves come from the live Hostaway
// listings, so a new area added in Hostaway shows up here automatically.
const LOCATION_COPY: Record<string, { description: string; image?: string }> = {
  dubai: {
    description: "Skyline views, world-class dining and beaches minutes away. Stay close to Downtown, the Marina and beyond.",
    image: "/assets/discover/downtown.webp",
  },
  fujairah: {
    description: "Where the mountains meet the sea. Resort living on the east coast with beaches, pools and quiet sunsets.",
  },
  sharjah: {
    description: "Calm, family-friendly neighbourhoods with green spaces, close to Dubai at a gentler pace.",
  },
  "abu dhabi": { description: "The capital's waterfront, culture and calm, from the Corniche to the islands." },
  "ras al khaimah": { description: "Beaches, mountains and resort calm, an hour from Dubai." },
};
const FALLBACK_CITIES = ["Dubai", "Fujairah", "Sharjah"];

type Destination = { name: string; count: number | null; image: string; description: string; isFeatured: boolean; url: string };

function buildDestinations(listings: Listing[]): Destination[] {
  const byCity = new Map<string, Listing[]>();
  listings.forEach((l) => {
    if (!l.city) return;
    byCity.set(l.city, [...(byCity.get(l.city) ?? []), l]);
  });
  const ranked = byCity.size
    ? [...byCity.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 3)
    : FALLBACK_CITIES.map((c) => [c, [] as Listing[]] as const);

  return ranked.map(([city, homes], i) => {
    const copy = LOCATION_COPY[city.toLowerCase()] ?? { description: `Handpicked Capital Stay homes in ${city}.` };
    // Curated photo where we have one; otherwise a real photo of one of our homes there.
    const image = copy.image ?? homes[0]?.images[0]?.url ?? homes[0]?.thumbnail ?? ["/assets/discover/discover2.webp", "/assets/discover/discover3.webp"][i % 2];
    return {
      name: city,
      count: homes.length || null,
      image,
      description: copy.description,
      isFeatured: i === 0,
      url: `/stays?city=${encodeURIComponent(city)}`,
    };
  });
}

function ExploreOptionsPage() {
  const navigate = useNavigate();
  const [listings, setListings] = useState<Listing[]>(() => getCachedListings() ?? []);
  useEffect(() => {
    let alive = true;
    getListings()
      .then((l) => alive && setListings(l))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const locations = useMemo(() => buildDestinations(listings), [listings]);

  return (
    <>
      <Helmet>
        {/* Schema for SEO to recognize these as served locations */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ItemList",
            "itemListElement": locations.map((loc, i) => ({
              "@type": "ListItem",
              "position": i + 1,
              "name": loc.name,
              "description": loc.description,
              "url": `https://www.capitalstayuae.com${loc.url}`
            }))
          })}
        </script>
      </Helmet>

      <style dangerouslySetInnerHTML={{ __html: `
        .journal-section { padding: 56px 16px; background-color: #f9f9f9; }
        .journal-header { margin-bottom: 32px; text-align: center; }
        .journal-main-title { font-family: var(--font-display, "Cormorant Garamond", serif); font-size: 2.5rem; font-weight: 500; color: #1A1A1A; }
        .journal-item {
          cursor: pointer;
          position: relative;
          display: block;
          overflow: hidden;
          border-radius: 14px;
          background: #fff;
          box-shadow: 0 10px 30px rgba(0,0,0,0.06);
        }
        .journal-img-wrapper { position: relative; width: 100%; height: 100%; overflow: hidden; }
        .journal-img-wrapper img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.8s ease; }
        .journal-item:hover img { transform: scale(1.05); }
        .featured-tag {
          position: absolute; top: 16px; left: 16px; z-index: 2;
          background: rgba(255,255,255,0.92); color: #0f172a;
          font-size: 0.65rem; font-weight: 800; letter-spacing: 0.1em;
          padding: 6px 12px; border-radius: 999px; text-transform: uppercase;
        }
        .card-overlay { position: absolute; inset: 0; background: linear-gradient(to top, rgba(0,0,0,0.8) 0%, transparent 60%); display: flex; flex-direction: column; justify-content: flex-end; padding: 22px; color: white; }
        .card-title { font-family: var(--font-display, "Cormorant Garamond", serif); font-size: 1.5rem; font-weight: 500; margin-bottom: 8px; }
        .journal-item.is-featured .card-title { font-size: 2rem; }
        .card-desc { font-size: 0.85rem; opacity: 0.8; margin-bottom: 14px; line-height: 1.5; max-width: 32rem; }
        .explore-link { font-size: 0.7rem; font-weight: 800; letter-spacing: 0.1em; display: flex; align-items: center; gap: 10px; }
        .explore-link svg { transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1); }
        .journal-item:hover .explore-link svg, .journal-item:focus-visible .explore-link svg { transform: translateX(8px); }
        .card-overlay { transition: background 0.6s ease; }
        .journal-item:hover .card-overlay { background: linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.1) 70%); }
        .journal-item:focus-visible { outline: 2px solid #2563eb; outline-offset: 3px; }
        @media (prefers-reduced-motion: reduce) { .journal-item img, .explore-link svg { transition: none !important; } }
      `}} />

      <section className="journal-section">
        <div className="journal-header">
          <h2 className="journal-main-title">Key Destinations</h2>
        </div>

        <MobileRail
          label="Key destinations"
          className="mx-auto max-w-7xl"
          slideClassName="w-[80%] h-[420px] sm:w-[46%]"
          desktopClassName="md:grid-cols-4 md:auto-rows-[260px] md:gap-[22px] md:h-auto"
          getSlideClassName={(i) => (locations[i]?.isFeatured ? "md:col-span-2 md:row-span-2 md:h-auto" : "md:col-span-2 md:h-auto")}
        >
          {locations.map((loc, idx) => (
            <motion.a
              key={loc.name}
              href={loc.url}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                navigate(loc.url);
              }}
              onPointerEnter={prefetchStays}
              onTouchStart={prefetchStays}
              className={`journal-item ${loc.isFeatured ? "is-featured" : ""}`}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: idx * 0.1 }}
            >
              <div className="journal-img-wrapper">
                <img src={loc.image} alt={`Holiday homes in ${loc.name}`} loading="lazy" />
                {loc.isFeatured && <span className="featured-tag">Featured</span>}
                <div className="card-overlay">
                  <h3 className="card-title">{loc.name}</h3>
                  <p className="card-desc">{loc.description}</p>
                  <div className="explore-link">
                    {loc.count ? `EXPLORE ${loc.count} ${loc.count === 1 ? "HOME" : "HOMES"} IN ${loc.name.toUpperCase()}` : `BOOK IN ${loc.name.toUpperCase()}`} <ArrowRightLong />
                  </div>
                </div>
              </div>
            </motion.a>
          ))}
        </MobileRail>
      </section>
    </>
  );
}

export default ExploreOptionsPage;