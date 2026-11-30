# Hostaway PHP proxy: setup instructions

The website is a static React build on cPanel, so the Hostaway API key can't live in the
frontend. A small PHP file on the same cPanel account (`/api/hostaway.php`) will hold the
key server-side and pass listings, availability and prices to the site.

There are two halves:

- **Part 1, cPanel, Hostaway and the booking site:** done in the browser. Paste the prompt
  below into Claude in Chrome.
- **Part 2, code:** done in this repo by Claude Code once Part 1's report comes back.

---

## Part 1: prompt for Claude in Chrome

Copy everything inside the box and paste it into Claude in Chrome. Log in to cPanel and
Hostaway in that browser first.

```text
You are helping me prepare my cPanel hosting for a small PHP API proxy that will connect my
website (www.capitalstayuae.com, a static React site) to the Hostaway API. Work through the
steps below in order. Do NOT change anything not listed here. Do NOT make any booking or
payment. Never type, copy, or repeat my Hostaway API key anywhere (not in chat, notes or
files); when a step needs it, stop and let me enter it myself.

STEP 1: Booking checkout URL (booking.capitalstayuae.com)
1. Open https://booking.capitalstayuae.com
2. Open any property, choose check-in and check-out dates about 2 weeks from now and 2 guests.
3. Click the Book / Reserve button. When the checkout page opens, copy its full URL.
   Do NOT fill in any details or pay. Close the checkout.
4. Also note the URL of the property page itself (before clicking Book).

STEP 2: cPanel account details
1. Open cPanel. In the right-hand "General Information" panel, note the "Home Directory"
   (looks like /home/USERNAME) and the cPanel username.
2. Open "Domains". Note the Document Root for capitalstayuae.com (expected: /public_html).

STEP 3: PHP version and extensions
1. Open "MultiPHP Manager". Note the PHP version used by capitalstayuae.com.
   If it is lower than 8.1, change it to the newest available 8.x (8.2 or 8.3) and apply.
2. Open "Select PHP Version" (or "PHP Extensions" / "MultiPHP INI Editor", whichever exists).
   Confirm these extensions are enabled: curl, json, openssl, mbstring.
   If curl or openssl is off, tick it and save. Note what you found.

STEP 4: Private folder for secrets and cache (OUTSIDE public_html)
1. Open "File Manager" and go to the Home Directory (/home/USERNAME), NOT public_html.
2. Create a folder named: capitalstay-private
3. Inside it create a folder named: cache
4. Set permissions: capitalstay-private = 700, cache = 700.
5. Inside capitalstay-private create a file named: hostaway-config.php
   Edit it and paste exactly this, replacing USERNAME with the real cPanel username:

<?php
// Hostaway API credentials. Lives outside public_html so it can never be downloaded.
return [
    'account_id'      => 'PASTE_ACCOUNT_ID_HERE',
    'api_key'         => 'PASTE_API_KEY_HERE',
    'allowed_origins' => [
        'https://www.capitalstayuae.com',
        'https://capitalstayuae.com',
    ],
    'cache_dir'       => '/home/USERNAME/capitalstay-private/cache',
];

6. Save the file and set its permissions to 600.
   Leave PASTE_ACCOUNT_ID_HERE and PASTE_API_KEY_HERE as they are.

STEP 5: Hostaway API credentials (I will enter the secret myself)
1. In a new tab open the Hostaway dashboard (https://dashboard.hostaway.com), then
   Settings > Hostaway API (sometimes under Settings > Integrations > API).
2. Note the Account ID shown there and tell me what it is.
3. STOP and tell me: "Please create an API key now (name it 'capitalstay website'),
   then open /home/USERNAME/capitalstay-private/hostaway-config.php in File Manager and
   replace PASTE_ACCOUNT_ID_HERE and PASTE_API_KEY_HERE yourself."
   Wait for me to say done. Do not read the file back afterwards.
4. While on the Hostaway dashboard, check Channels / Booking engine settings and note
   the name and ID of the direct booking channel (the one used by
   booking.capitalstayuae.com), if shown.

STEP 6: Check what is live in public_html (read only, change nothing)
1. In File Manager open /public_html (the Document Root from step 2).
2. Open .htaccess (enable "Show hidden files" in Settings if needed) and copy its full
   contents into your report.
3. Note whether a folder named "api" already exists in public_html.

STEP 7: Report
Give me one report in this exact format so I can paste it to my developer:

HOSTAWAY PHP SETUP REPORT
- Property page URL:
- Checkout URL (after clicking Book):
- cPanel username:
- Home directory:
- Document root for capitalstayuae.com:
- PHP version (before -> after):
- Extensions curl / json / openssl / mbstring:
- capitalstay-private + cache folders created (yes/no, permissions):
- hostaway-config.php created (yes/no, permissions):
- Credentials entered by owner (yes/no):
- Hostaway Account ID:
- Direct booking channel name / ID:
- public_html/api already exists (yes/no):
- Live public_html/.htaccess contents:
- Anything that failed or looked different from these instructions:
```

---

## Part 2: code work in this repo (Claude Code)

Paste the report from Part 1 back to Claude Code. It will then:

1. **`public/api/hostaway.php`** (deployed to `public_html/api/` by the existing FTP
   workflow). It loads the config from `../../capitalstay-private/hostaway-config.php`,
   gets an OAuth token via `POST https://api.hostaway.com/v1/accessTokens`
   (client_credentials, client_id = Account ID, client_secret = API key), caches the token
   and responses in the `cache` folder, and exposes read-only routes:
   - `?action=listings`: all listings (cached ~15 min)
   - `?action=listing&id=…`: one listing
   - `?action=calendar&id=…&start=YYYY-MM-DD&end=YYYY-MM-DD`: availability
   - `?action=quote&id=…&start=…&end=…&guests=…`: price via
     `/listings/{id}/calendar/priceDetails`

   It validates every parameter, only answers GET from the allowed origins, strips fields
   the site doesn't need, and never returns the token or key.
2. **`.htaccess`**: both copies currently block every `.php` file. Add an exception for
   `^api/hostaway\.php$` placed *before* the block rule, and merge the root and `public/`
   versions so the deployed file keeps the HTTPS/www redirect and security rules.
3. **Frontend**: `src/components/lib/hostaway.ts` client; Properties page with live
   listings, search and filters; Property page with an availability calendar (booked dates
   disabled) and a live price quote; a **Book now** button that deep-links to the
   Hostaway checkout using the URL format captured in Part 1.
4. **Local dev**: Vite proxy for `/api` so the site works with `npm run dev`.
5. Update `docs/TODO.md` and test against the live endpoint after deploy.

### Security notes
- The key lives only in `hostaway-config.php`, outside `public_html`, permission 600.
- Never put the key in a `VITE_*` variable, the repo, or GitHub secrets for the frontend.
- If the key is ever exposed, revoke it in Hostaway > Settings > Hostaway API and create
  a new one.

---

## Part 3: test after merging to main

The GitHub Action deploys `dist/` (including `api/hostaway.php` and `.htaccess`) to cPanel.
When it finishes:

1. **Setup check:** open https://www.capitalstayuae.com/api/hostaway.php?action=health
   Every item should be `true`. It shows yes/no only, never the key.
   - `config_file_found: false`: the file isn't at `/home/c98s02l4opds/capitalstay-private/hostaway-config.php`.
   - `config_file_valid: false`: the file has a typo (the editor mix-up). Re-paste the template from Part 1.
   - `account_id_set` / `api_key_set: false`: a `PASTE_..._HERE` placeholder is still there.
   - `cache_dir_writable: false`: check the `cache_dir` path in the file and that `cache` exists.
   - An `auth_failed` error instead: the Account ID or key is wrong.
2. **Listings:** https://www.capitalstayuae.com/stays shows your real homes, photos and prices.
3. **Property:** open one. The calendar greys out booked dates. Pick dates and the price
   breakdown appears. If it says "About AED … before fees" instead of a breakdown, the
   price-quote call needs adjusting, so tell Claude Code.
4. **Book now:** opens booking.capitalstayuae.com for that home with the same dates and guests.
   If the dates aren't kept, tell Claude Code what URL it opened.
5. **Security:** https://www.capitalstayuae.com/api/test.php (or any other .php) must give 403 Forbidden.
6. **Rotate the key** in Hostaway, paste the new one into the config file, and re-run step 1.
