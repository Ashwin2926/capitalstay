<?php
/**
 * Capital Stay: read-only Hostaway proxy for the website.
 *
 * Keeps the Hostaway API key on the server. The browser calls:
 *   /api/hostaway.php?action=listings
 *   /api/hostaway.php?action=listing&id=389025
 *   /api/hostaway.php?action=calendar&id=389025&start=2026-12-01&end=2027-02-28
 *   /api/hostaway.php?action=quote&id=389025&start=2026-12-13&end=2026-12-15&guests=2
 *   /api/hostaway.php?action=health      (setup check; reports yes/no only, never values)
 *
 * Secrets live outside public_html in ~/capitalstay-private/hostaway-config.php:
 *   return ['account_id' => '...', 'api_key' => '...', 'allowed_origins' => [...], 'cache_dir' => '...'];
 */

declare(strict_types=1);

const HOSTAWAY_BASE = 'https://api.hostaway.com/v1';
const TTL_LISTINGS  = 900;   // 15 min: after this, refresh in the background
const STALE_LISTINGS = 604800; // keep serving the last good copy for up to 7 days while refreshing
const TTL_CALENDAR  = 300;   // 5 min
const TTL_QUOTE     = 300;   // 5 min
const TTL_TOKEN     = 86400 * 30; // Hostaway tokens last much longer; refresh monthly or on 401
// Prices must match booking.capitalstayuae.com, which sells on Hostaway's booking-engine
// channel with a nightly markup (5% measured on 30 Nov 2026: 805 -> 845.25 per night).
// Override in hostaway-config.php with 'booking_channel_id' / 'nightly_markup_percent'.
const DEFAULT_BOOKING_CHANNEL_ID = 2013;
const DEFAULT_NIGHTLY_MARKUP     = 5.0;
const CACHE_VERSION = 'v2';   // bump when the shape or pricing of cached data changes
const RATE_LIMIT    = 60;    // uncached Hostaway calls per IP...
const RATE_WINDOW   = 600;   // ...per 10 minutes

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');

function respond(int $status, array $body, int $maxAge = 0): never
{
    http_response_code($status);
    header($maxAge > 0 ? "Cache-Control: public, max-age=$maxAge" : 'Cache-Control: no-store');
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(int $status, string $code, string $message): never
{
    if (!empty($GLOBALS['IN_BACKGROUND'])) {
        error_log("hostaway proxy: background refresh failed: $code");
        exit;
    }
    respond($status, ['ok' => false, 'error' => $code, 'message' => $message]);
}

// ---------------------------------------------------------------- config

function load_config(): array
{
    static $config = null;
    if ($config !== null) return $config;

    $path = dirname(__DIR__, 2) . '/capitalstay-private/hostaway-config.php';
    $config = ['_found' => is_file($path), '_valid' => false];
    if (!$config['_found']) return $config;

    try {
        $loaded = include $path;
    } catch (Throwable $e) {
        error_log('hostaway proxy: config failed to load: ' . $e->getMessage());
        return $config;
    }
    if (!is_array($loaded)) return $config;

    $config = $loaded + ['_found' => true];
    $config['_valid'] = true;
    $config['account_id'] = trim((string)($config['account_id'] ?? ''));
    $config['api_key'] = trim((string)($config['api_key'] ?? ''));
    $config['allowed_origins'] = (array)($config['allowed_origins'] ?? []);
    $config['cache_dir'] = rtrim((string)($config['cache_dir'] ?? (dirname($path) . '/cache')), '/');
    return $config;
}

function has_real_value(string $v): bool
{
    return $v !== '' && stripos($v, 'PASTE_') === false;
}

// ---------------------------------------------------------------- cache

function cache_path(string $key): string
{
    return load_config()['cache_dir'] . '/' . hash('sha256', $key) . '.json';
}

function cache_get(string $key, int $ttl): mixed
{
    $file = cache_path($key);
    if (!is_file($file) || filemtime($file) < time() - $ttl) return null;
    $data = json_decode((string)@file_get_contents($file), true);
    return $data['v'] ?? null;
}

function cache_set(string $key, mixed $value): void
{
    $file = cache_path($key);
    $tmp = $file . '.' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, json_encode(['v' => $value])) !== false) {
        @chmod($tmp, 0600);
        @rename($tmp, $file);
    }
}

function cache_age(string $key): ?int
{
    $file = cache_path($key);
    return is_file($file) ? time() - (int)filemtime($file) : null;
}

/**
 * Stale-while-revalidate: answer from the cache at once; if the copy is older than $fresh,
 * send the response, close the connection, then refresh it from Hostaway so the next
 * visitor gets new data without waiting.
 */
function serve_cached(string $key, int $fresh, int $maxStale, callable $load, string $field, int $maxAge): never
{
    $age = cache_age($key);
    if ($age !== null && $age <= $maxStale && ($value = cache_get($key, $maxStale)) !== null) {
        $lock = cache_path("lock:$key");
        $needsRefresh = $age > $fresh && (!is_file($lock) || filemtime($lock) < time() - 120);
        if (!$needsRefresh) respond(200, ['ok' => true, $field => $value], $maxAge);

        @touch($lock);
        send_and_continue(['ok' => true, $field => $value], $maxAge);
        $GLOBALS['IN_BACKGROUND'] = true;
        cache_set($key, $load());
        @unlink($lock);
        exit;
    }
    $value = $load();
    cache_set($key, $value);
    respond(200, ['ok' => true, $field => $value], $maxAge);
}

function send_and_continue(array $body, int $maxAge): void
{
    ignore_user_abort(true);
    @set_time_limit(120);
    $json = json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    http_response_code(200);
    header("Cache-Control: public, max-age=$maxAge");
    header('Content-Length: ' . strlen($json));
    header('Connection: close');
    echo $json;
    if (function_exists('fastcgi_finish_request')) {
        fastcgi_finish_request();
    } elseif (function_exists('litespeed_finish_request')) {
        litespeed_finish_request();
    } else {
        while (ob_get_level() > 0) ob_end_flush();
        flush();
    }
}

function cache_delete(string $key): void
{
    @unlink(cache_path($key));
}

// ---------------------------------------------------------------- rate limit

function rate_limit(): void
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $file = cache_path('rate:' . $ip);
    $now = time();
    $hits = [];
    if (is_file($file)) {
        $hits = json_decode((string)@file_get_contents($file), true)['v'] ?? [];
    }
    $hits = array_values(array_filter($hits, fn($t) => $t > $now - RATE_WINDOW));
    if (count($hits) >= RATE_LIMIT) {
        header('Retry-After: 60');
        fail(429, 'rate_limited', 'Too many requests. Please try again in a minute.');
    }
    $hits[] = $now;
    cache_set('rate:' . $ip, $hits);
}

// ---------------------------------------------------------------- Hostaway

function hostaway_token(bool $refresh = false): string
{
    $config = load_config();
    if (!$refresh && ($token = cache_get('token', TTL_TOKEN))) return $token;

    $ch = curl_init(HOSTAWAY_BASE . '/accessTokens');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query([
            'grant_type' => 'client_credentials',
            'client_id' => $config['account_id'],
            'client_secret' => $config['api_key'],
            'scope' => 'general',
        ]),
        CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded', 'Cache-control: no-cache'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
    ]);
    $raw = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);

    $data = is_string($raw) ? json_decode($raw, true) : null;
    $token = $data['access_token'] ?? null;
    if ($status !== 200 || !is_string($token)) {
        error_log("hostaway proxy: token request failed with HTTP $status");
        fail(502, 'auth_failed', 'Could not connect to the booking system.');
    }
    cache_set('token', $token);
    return $token;
}

function hostaway(string $method, string $path, array $query = [], ?array $json = null): array
{
    rate_limit();
    $url = HOSTAWAY_BASE . $path . ($query ? '?' . http_build_query($query) : '');

    for ($attempt = 0; $attempt < 2; $attempt++) {
        $ch = curl_init($url);
        $headers = ['Authorization: Bearer ' . hostaway_token($attempt > 0), 'Cache-control: no-cache'];
        $opts = [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_CUSTOMREQUEST => $method];
        if ($json !== null) {
            $headers[] = 'Content-Type: application/json';
            $opts[CURLOPT_POSTFIELDS] = json_encode($json);
        }
        $opts[CURLOPT_HTTPHEADER] = $headers;
        curl_setopt_array($ch, $opts);
        $raw = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);

        if ($status === 401 || $status === 403) {
            cache_delete('token');
            continue; // retry once with a fresh token
        }
        $data = is_string($raw) ? json_decode($raw, true) : null;
        if ($status === 404) fail(404, 'not_found', 'Property not found.');
        if ($status === 429) fail(503, 'busy', 'The booking system is busy. Please try again shortly.');
        if ($status < 200 || $status >= 300 || !is_array($data) || ($data['status'] ?? '') !== 'success') {
            error_log("hostaway proxy: $method $path failed with HTTP $status");
            fail(502, 'upstream_error', 'The booking system did not respond as expected.');
        }
        return $data;
    }
    fail(502, 'auth_failed', 'Could not connect to the booking system.');
}

// ---------------------------------------------------------------- shaping

/** Nightly prices shown before a live quote (listing "from" price, calendar) get the booking-engine markup. */
function nightly(mixed $v): int|float|null
{
    if (!is_numeric($v)) return null;
    $pct = (float)(load_config()['nightly_markup_percent'] ?? DEFAULT_NIGHTLY_MARKUP);
    return round(($v + 0) * (1 + $pct / 100), 2);
}

function str_or_null(mixed $v): ?string
{
    $v = is_string($v) ? trim($v) : '';
    return $v === '' ? null : $v;
}

function num_or_null(mixed $v): int|float|null
{
    return is_numeric($v) ? $v + 0 : null;
}

function shape_listing(array $l, bool $full): array
{
    $images = $l['listingImages'] ?? [];
    usort($images, fn($a, $b) => ($a['sortOrder'] ?? 0) <=> ($b['sortOrder'] ?? 0));
    $images = array_values(array_filter(array_map(fn($i) => [
        'url' => str_or_null($i['url'] ?? null),
        'caption' => str_or_null($i['caption'] ?? null),
    ], $images), fn($i) => $i['url'] !== null));

    $out = [
        'id' => (int)$l['id'],
        'name' => str_or_null($l['externalListingName'] ?? null) ?? str_or_null($l['name'] ?? null) ?? 'Capital Stay home',
        'city' => str_or_null($l['city'] ?? null),
        'area' => str_or_null($l['state'] ?? null),
        'thumbnail' => str_or_null($l['thumbnailUrl'] ?? null) ?? ($images[0]['url'] ?? null),
        'guests' => num_or_null($l['personCapacity'] ?? null),
        'bedrooms' => num_or_null($l['bedroomsNumber'] ?? null),
        'bathrooms' => num_or_null($l['bathroomsNumber'] ?? null),
        'beds' => num_or_null($l['bedsNumber'] ?? null),
        'price' => nightly($l['price'] ?? null),
        'currency' => str_or_null($l['currencyCode'] ?? null) ?? 'AED',
        'rating' => num_or_null($l['averageReviewRating'] ?? null),
        'minNights' => num_or_null($l['minNights'] ?? null),
        'roomType' => str_or_null($l['roomType'] ?? null),
        'amenities' => array_values(array_filter(array_map(
            fn($a) => str_or_null($a['amenityName'] ?? null),
            $l['listingAmenities'] ?? []
        ))),
    ];
    if ($full) {
        $out += [
            'description' => str_or_null($l['description'] ?? null),
            'houseRules' => str_or_null($l['houseRules'] ?? null),
            'images' => $images,
            'checkInFrom' => num_or_null($l['checkInTimeStart'] ?? null),
            'checkOutBy' => num_or_null($l['checkOutTime'] ?? null),
            'maxNights' => num_or_null($l['maxNights'] ?? null),
        ];
    } else {
        $out['images'] = array_slice($images, 0, 5);
    }
    return $out;
}

// ---------------------------------------------------------------- input

function param_id(): int
{
    $id = $_GET['id'] ?? '';
    if (!is_string($id) || !preg_match('/^\d{1,10}$/', $id)) fail(400, 'bad_id', 'Invalid property id.');
    return (int)$id;
}

function param_date(string $name): DateTimeImmutable
{
    $v = $_GET[$name] ?? '';
    $d = is_string($v) ? DateTimeImmutable::createFromFormat('!Y-m-d', $v) : false;
    if (!$d || $d->format('Y-m-d') !== $v) fail(400, 'bad_date', "Invalid $name date (use YYYY-MM-DD).");
    return $d;
}

function param_range(int $maxDays): array
{
    $start = param_date('start');
    $end = param_date('end');
    $days = (int)$start->diff($end)->format('%r%a');
    if ($days < 1 || $days > $maxDays) fail(400, 'bad_range', 'Invalid date range.');
    $today = new DateTimeImmutable('today', new DateTimeZone('Asia/Dubai'));
    if ($end < $today) fail(400, 'bad_range', 'Dates are in the past.');
    return [$start->format('Y-m-d'), $end->format('Y-m-d')];
}

// ---------------------------------------------------------------- request

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$config = load_config();
if ($origin !== '') {
    if (!in_array($origin, $config['allowed_origins'] ?? [], true)) fail(403, 'forbidden_origin', 'Origin not allowed.');
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') fail(405, 'method_not_allowed', 'Only GET is supported.');

$action = (string)($_GET['action'] ?? '');

if ($action === 'health') {
    $cacheOk = $config['_valid'] && is_dir($config['cache_dir']) && is_writable($config['cache_dir']);
    $credsOk = $config['_valid'] && has_real_value($config['account_id']) && has_real_value($config['api_key']);
    $tokenOk = false;
    if ($credsOk && $cacheOk) {
        hostaway_token(true); // fails with auth_failed if the credentials are wrong
        $tokenOk = true;
    }
    respond(200, ['ok' => $tokenOk, 'checks' => [
        'config_file_found' => $config['_found'],
        'config_file_valid' => $config['_valid'],
        'account_id_set' => $config['_valid'] && has_real_value($config['account_id']),
        'api_key_set' => $config['_valid'] && has_real_value($config['api_key']),
        'cache_dir_writable' => $cacheOk,
        'hostaway_login' => $tokenOk,
        'php_version' => PHP_VERSION,
    ]]);
}

if (!$config['_valid'] || !has_real_value($config['account_id']) || !has_real_value($config['api_key'])) {
    fail(503, 'not_configured', 'Live availability is temporarily unavailable.');
}

switch ($action) {
    case 'listings': {
        serve_cached('listings:' . CACHE_VERSION, TTL_LISTINGS, STALE_LISTINGS, function () {
            $all = [];
            for ($offset = 0; $offset < 1000; $offset += 100) {
                $page = hostaway('GET', '/listings', ['limit' => 100, 'offset' => $offset, 'includeResources' => 1]);
                $rows = $page['result'] ?? [];
                foreach ($rows as $l) {
                    if (!is_array($l) || !isset($l['id'])) continue;
                    $all[] = shape_listing($l, false);
                    // The same response holds the full details, so warm each property page too.
                    cache_set('listing:' . CACHE_VERSION . ':' . (int)$l['id'], shape_listing($l, true));
                }
                if (count($rows) < 100) break;
            }
            return $all;
        }, 'listings', 300);
    }

    case 'listing': {
        $id = param_id();
        serve_cached('listing:' . CACHE_VERSION . ":$id", TTL_LISTINGS, STALE_LISTINGS, function () use ($id) {
            $data = hostaway('GET', "/listings/$id", ['includeResources' => 1]);
            if (!is_array($data['result'] ?? null) || !isset($data['result']['id'])) fail(404, 'not_found', 'Property not found.');
            return shape_listing($data['result'], true);
        }, 'listing', 300);
    }

    case 'calendar': {
        $id = param_id();
        [$start, $end] = param_range(400);
        $key = 'calendar:' . CACHE_VERSION . ":$id:$start:$end";
        if (($cached = cache_get($key, TTL_CALENDAR)) === null) {
            $data = hostaway('GET', "/listings/$id/calendar", ['startDate' => $start, 'endDate' => $end]);
            $cached = array_values(array_map(fn($d) => [
                'date' => (string)($d['date'] ?? ''),
                'available' => (bool)($d['isAvailable'] ?? false),
                'price' => nightly($d['price'] ?? null),
                'minStay' => num_or_null($d['minimumStay'] ?? null),
                'noArrival' => (bool)($d['closedOnArrival'] ?? false),
                'noDeparture' => (bool)($d['closedOnDeparture'] ?? false),
            ], array_filter($data['result'] ?? [], 'is_array')));
            cache_set($key, $cached);
        }
        respond(200, ['ok' => true, 'days' => $cached], 120);
    }

    case 'quote': {
        $id = param_id();
        [$start, $end] = param_range(90);
        $guests = (int)($_GET['guests'] ?? 1);
        if ($guests < 1 || $guests > 30) fail(400, 'bad_guests', 'Invalid number of guests.');
        $key = 'quote:' . CACHE_VERSION . ":$id:$start:$end:$guests";
        if (($cached = cache_get($key, TTL_QUOTE)) === null) {
            $data = hostaway('POST', "/listings/$id/calendar/priceDetails", [], [
                'startingDate' => $start,
                'endingDate' => $end,
                'numberOfGuests' => $guests,
                // Same channel as the booking site, so markups and fees match its checkout.
                'channelId' => (int)($config['booking_channel_id'] ?? DEFAULT_BOOKING_CHANNEL_ID),
            ]);
            $r = $data['result'] ?? [];
            $r = is_array($r['price'] ?? null) ? $r['price'] : $r;
            $components = [];
            foreach (($r['components'] ?? []) as $c) {
                if (!is_array($c) || (isset($c['isIncludedInTotalPrice']) && !$c['isIncludedInTotalPrice'])) continue;
                $total = num_or_null($c['total'] ?? $c['value'] ?? null);
                $title = str_or_null($c['title'] ?? null) ?? str_or_null($c['name'] ?? null);
                if ($total !== null && $title !== null) $components[] = ['title' => $title, 'total' => $total];
            }
            $cached = [
                'total' => num_or_null($r['totalPrice'] ?? null),
                'currency' => str_or_null($r['currency'] ?? null),
                'components' => $components,
            ];
            if ($cached['total'] === null) fail(502, 'no_price', 'Price not available for these dates.');
            cache_set($key, $cached);
        }
        respond(200, ['ok' => true, 'quote' => $cached]);
    }

    default:
        fail(400, 'bad_action', 'Unknown action.');
}
