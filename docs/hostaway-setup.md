# Hostaway setup (cPanel)

The website shows Hostaway listings through `public/api/hostaway.php`, which is deployed with the
site to `public_html/api/hostaway.php`. That file reads your Hostaway key from a config file
**outside** `public_html`, so visitors can never see it.

## One-time: add the key on the server

1. Log in to cPanel and open **File Manager**.
2. Go to your **home folder** (the folder that *contains* `public_html`, usually `/home/<cpanel-user>/`).
   Do **not** put the file inside `public_html`.
3. Click **+ File**, name it `hostaway-config.php`, then right-click it > **Edit** and paste:

   ```php
   <?php
   return [
       'account_id' => 'YOUR_ACCOUNT_ID',
       'api_key'    => 'YOUR_API_KEY',
   ];
   ```

4. Replace the two values, keep the quotes, **Save**.
5. Right-click the file > **Change Permissions** > set to `600` (owner read/write only).

The proxy also creates a `hostaway-cache` folder next to that file for short-lived copies of listings
and the Hostaway login token. It is safe to delete; it rebuilds itself.

## Check it works

Open these in a browser:

| URL | Expected |
|---|---|
| `https://capitalstayuae.com/api/hostaway.php?action=health` | `{"ok":true,"configFound":true,"cacheWritable":true}` |
| `https://capitalstayuae.com/api/hostaway.php?action=listings` | your listings as JSON |
| `https://capitalstayuae.com/api/hostaway.php?action=prices` | lowest nightly price per listing (first load can take ~15 s) |

If `configFound` is `false`, the file is in the wrong folder or has the wrong name.
If `ok` is `true` but listings fail, the Account ID or key is wrong, or the key was deleted in Hostaway.

## Changing or revoking the key

Create a new key in Hostaway > Settings > Hostaway API, edit `hostaway-config.php`, then delete the
`hostaway-cache` folder so the old login token is dropped. Delete the old key in Hostaway.

## What the proxy exposes

Only public listing data: name, city, rooms, guests, photos, amenities, description, house rules,
check-in/out times, cleaning fee, a map position rounded to about 100 m, the availability calendar and
price quotes. Owner details, exact addresses, reservations and guest data are never returned.
