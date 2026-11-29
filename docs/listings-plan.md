# Hostaway listings on capitalstayuae.com: audit and build plan

Date: 29 Nov 2026. Goal: guests find, compare and price a property on capitalstayuae.com, then pay on
Hostaway's checkout (booking.capitalstayuae.com). The site never takes card details.

## 1. Audit: how guests find a property today

Every path to a property leaves the site, and several are broken.

| # | Where | What happens now | Problem |
|---|---|---|---|
| A1 | Home > Key Destinations (3 cards) | Opens `booking.capitalstayuae.com/listings/389018`, `457363`, `389016` in a new tab | **All three return 404.** Those listings no longer exist (none of the 15 active IDs). Palm Jumeirah has no active listing at all. |
| A2 | Hero search bar | Requires both dates, then opens the Hostaway search in a **new tab** | Guests cannot browse without dates. "Ras Al-Khaimah" is offered but has no listings. Leaves the site. |
| A3 | Lettings: "View Long-Term Properties" and "Book Short-Term Stay" | Both go to the Hostaway home page, same tab | Same destination for two different promises. Buttons, not links, so search engines do not follow them. |
| A4 | Navbar | Home, Landlord Services, Guest Services (airport transfer, maid, car, chef, yacht), About | **No way to browse stays from the menu.** "Yatch" typo. |
| A5 | 24 location pages (`/luxury-apartments-in-…`) | One "Book" link to the Hostaway home page | Pages rank for "apartments in Dubai Marina" etc. but show no actual apartments. |
| A6 | Footer "Book Now", About paragraph link, 404 page | Hostaway home or search | Leaves the site. |
| A7 | FAQ "property management" link | `/management` | **404.** Real page is `/landlord-services/property-management`. |
| A8 | Location page breadcrumb "Locations" | `/locations` | **404.** No such page. |
| A9 | `sitemap.xml` (56 URLs) | Submitted to Google | **30 are broken:** 23 `/locations/…` (route does not exist), `/about-us`, `/contact-us`, `/explore`, `/management`, 3 malformed `/https:/booking…` entries. Also duplicates (`/` twice, Palm Jumeirah in two cases). No property pages. |
| A10 | Home page title | `Lettings` sets the page title to "Luxury Short Term Rentals…" on the home page | Two components fight over the home page title. |
| A11 | Footer social icons | Facebook, LinkedIn, TikTok link to the sites' home pages | Placeholder links. |

Hostaway data to clean up (the site shows whatever Hostaway has):
- "**Captal** Stay" typo on 389023 and 389032.
- Three Fujairah listings with near-identical names (389019, 389021, 389023); 389032 too.
- 389019 is named "2 Bed" but set to 3 bedrooms; 389021 likewise. JBR "3 Bed" is set to 4.
- No photo captions on any listing (fine; we use the property name for alt text).
- Base "price" field (e.g. AED 10,000 for Address Opera) does not match real nightly rates; we will show
  calendar prices instead.

## 2. What we build

### Pages

**`/stays`: all properties**
- Compact search bar at the top (destination, dates, guests), the same control as the home hero, sticky on scroll.
- Filter chips: Area, Guests, Bedrooms. Sort: Recommended, Price low to high, Price high to low, Most guests.
- Result count ("15 stays", "4 stays free for 5–8 Dec").
- Cards: swipeable photos (first 5, lazy), area, name, bedrooms · bathrooms · guests, "from AED 605 / night".
- Grid: 3 columns desktop, 2 tablet, 1 phone. On phones filters open in a bottom sheet.
- Loading skeletons, an empty state with "Clear filters" and a WhatsApp "Ask us" link,
  and a friendly fallback if Hostaway is down.
- Filters and dates live in the URL (`/stays?area=dubai-marina&start=…&end=…&guests=2`) so searches can be shared and the back button works.

**`/stays/:id/:slug`: one property** (e.g. `/stays/401860/address-opera-3br-burj-khalifa-view`)
- Gallery: one large + four photos on desktop, swipe carousel with counter on phones, full-screen viewer for all photos.
- Title, area, bedrooms / bathrooms / beds / guests, description with "Read more".
- Amenities: top 8 with icons, "Show all 56" in a dialog.
- Booking card (sticky on the right on desktop; sticky bottom bar on phones):
  date-range calendar with booked nights crossed out and minimum stay enforced, guest stepper capped at
  the property's capacity, live price (base + cleaning + VAT = total, from Hostaway), and **Reserve**,
  which opens Hostaway checkout pre-filled with property, dates and guests.
- Check-in / check-out times, house rules, cancellation policy, approximate map location.
- "Ask about this property" on WhatsApp with the property name pre-filled.
- "More stays in this area".

### Connect the rest of the site

| Today | After |
|---|---|
| Hero search opens Hostaway in a new tab, dates required | Goes to `/stays` on our site; dates optional; destinations built from real listing areas |
| Key Destinations: 3 dead links | Each card opens `/stays?area=…`; Palm Jumeirah swapped for an area we have (JBR beachfront) unless a Palm listing is coming |
| Lettings buttons | "Book Short-Term Stay" → `/stays`; "View Long-Term Properties" → see question 2 below |
| Navbar | New top-level **Stays** item (desktop and phone menu); fix "Yatch" |
| Location pages | "Available stays in Dubai Marina" row with live cards; hidden when the area has none |
| Footer Book Now, About link, 404 page | `/stays` |
| FAQ `/management`, breadcrumb `/locations` | Point to real pages |
| Sitemap | Remove the 30 broken URLs and duplicates; add `/stays` and every property page |

### Behind the scenes
- Proxy: `public/api/hostaway.php` (done; see `docs/hostaway-setup.md`).
- Area per listing: Hostaway only stores the city, so a small table in the site code maps each listing
  ID to an area (Dubai Marina, Downtown, JVC…). New listings show under their city until added.
- Search engines: `VacationRental` structured data on each property page; property URLs in the sitemap,
  fetched from the live proxy at build time.
- Speed: only cover photos on cards; property pages load 5 photos first; pages are code-split.
- Analytics events: search, filter, view property, price shown, Reserve clicked.
- Accessibility: keyboard-usable calendar and filters, labelled controls, 44 px touch targets,
  reduced-motion respected.

## Status (29 Nov 2026)

Built on branch `claude/practical-babbage-8kfsq3`: phases 1–5 below, except putting the key on the server.
- `/stays` and `/stays/:id/:slug` pages, live calendar, price quote and Reserve hand-off.
- Hero search, Key Destinations (Palm Jumeirah replaced by JBR Beachfront), Lettings buttons, navbar
  **Stays**, footer, About link, 404 page and all 24 location pages now lead to `/stays`.
- Fixed: dead FAQ `/management` link, `/locations` breadcrumb, location page canonical URLs (pointed at
  404s), sitemap (30 broken URLs removed), duplicate home page title, "Yatch".
- Local development without a key: `npm run dev:mock` (fake Hostaway in `scripts/dev/`).
- Still to do: phase 0 (upload `hostaway-config.php`, see `docs/hostaway-setup.md`), then check on the live
  site that Hostaway honours the date filter (`availabilityDateStart/End`) and that checkout opens pre-filled.

## 3. Order of work

| Phase | What | Visible to guests |
|---|---|---|
| 0 | Proxy goes live: merge to `main`, upload `hostaway-config.php`, check `?action=health` | No |
| 1 | Quick fixes: A1 dead cards, A7, A8, A9 sitemap, A10, "Yatch" | Yes, small |
| 2 | `/stays` page | Yes |
| 3 | Property page with calendar, price and Reserve | Yes |
| 4 | Wire up hero search, Key Destinations, Lettings, navbar, footer, location pages | Yes |
| 5 | Structured data, sitemap, analytics, speed and accessibility pass | No |
| 6 | Review on a preview branch, test a real booking path up to payment, launch | Yes |

## 4. Open questions

1. Hostaway listing names: will you fix the typos and duplicates in Hostaway, or should the site use
   its own display names?
2. Long-term lettings: are long-term (monthly) properties in Hostaway too, or handled separately
   (enquiry form, WhatsApp)?
3. Palm Jumeirah card: swap for JBR beachfront, or is a Palm listing coming?
4. Menu label: "Stays", "Book a Stay" or "Properties"?
5. Area for each listing (please correct):
   389019, 389021, 389023, 389032 Fujairah (The Address) · 389025 Sharjah (Al Zahia) ·
   389028, 417170, 444184 Meydan (Azizi Riviera) · 389031 Dubailand (Liwan) · 389035 JBR ·
   401860 Downtown (Address Opera) · 431311 La Mer · 439751 MBR City ·
   570953 Dubai Marina · 605728 JVC.
