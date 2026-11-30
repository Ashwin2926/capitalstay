# To-do

## Hostaway listings and booking on the website (built, testing after merge)

Built: PHP proxy (`public/api/hostaway.php`), `/stays` listings page with search and filters,
`/stays/:id` property page with availability calendar, live price and Book now (hands off to
booking.capitalstayuae.com with dates and guests). Setup and test steps:
`docs/hostaway-php-setup.md`.

- [ ] Merge to main, wait for the deploy, run the checks in `docs/hostaway-php-setup.md` (Part 3)
- [ ] Rotate the Hostaway API key (it appeared in browser screenshots during setup)
- [ ] Once live data looks right, point the site's other "Book now" links (footer, Lettings,
      About, property pages) to `/stays` instead of the booking site home page

## Mobile layouts site-wide
- [ ] Audit other pages for sections that stack into one long column on mobile; prefer
      side-by-side grids or swipeable rows (done on the Team page).
