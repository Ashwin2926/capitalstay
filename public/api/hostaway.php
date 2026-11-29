<?php
/**
 * Capital Stay ↔ Hostaway proxy.
 *
 * The website calls this file; this file calls the Hostaway API with the secret key.
 * The key lives in hostaway-config.php OUTSIDE the public web folder (see docs/hostaway-setup.md),
 * so visitors can never see it. Only public listing information is passed back to the browser.
 *
 * Actions (all GET):
 *   ?action=health                                   is the proxy configured?
 *   ?action=listings[&start=&end=&guests=]           all active listings (card data)
 *   ?action=listing&id=                              one listing with photos + amenities
 *   ?action=calendar&id=&start=&end=                 availability + nightly price per day
 *   ?action=quote&id=&start=&end=&guests=            exact price for a stay (base, cleaning, taxes, total)
 *   ?action=prices                                   lowest available nightly price per listing (next 90 days)
 */

declare(strict_types=1);

const LISTINGS_TTL = 600;      // 10 min
const LISTING_TTL = 600;       // 10 min
const CALENDAR_TTL = 120;      // 2 min
const QUOTE_TTL = 120;         // 2 min
const PRICES_TTL = 21600;      // 6 h
const RATE_LIMIT_PER_MIN = 90; // per visitor IP, uncached + cached requests

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    respond(405, ['error' => 'Method not allowed']);
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

function find_config(): ?string
{
    $candidates = array_filter([
        getenv('HOSTAWAY_CONFIG') ?: null,
        dirname(__DIR__, 2) . '/hostaway-config.php', // /home/<user>/hostaway-config.php when the site is in public_html
        dirname(__DIR__, 3) . '/hostaway-config.php', // site in a sub-folder of public_html
        dirname(__DIR__) . '/../hostaway-config.php',
    ]);
    foreach ($candidates as $path) {
        if (is_file($path) && is_readable($path)) {
            return $path;
        }
    }
    return null;
}

$configPath = find_config();
$config = $configPath ? require $configPath : null;
$accountId = is_array($config) ? trim((string)($config['account_id'] ?? '')) : '';
$apiKey = is_array($config) ? trim((string)($config['api_key'] ?? '')) : '';
$apiBase = rtrim(is_array($config) && !empty($config['api_base']) ? (string)$config['api_base'] : 'https://api.hostaway.com/v1', '/');

$cacheDir = $configPath ? dirname($configPath) . '/hostaway-cache' : sys_get_temp_dir() . '/hostaway-cache';
if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0700, true);
}
if (!is_dir($cacheDir) || !is_writable($cacheDir)) {
    $cacheDir = sys_get_temp_dir() . '/hostaway-cache-' . substr(md5(__DIR__), 0, 8);
    @mkdir($cacheDir, 0700, true);
}

$action = (string)($_GET['action'] ?? '');

if ($action === 'health') {
    respond(200, [
        'ok' => $accountId !== '' && $apiKey !== '',
        'configFound' => $configPath !== null,
        'cacheWritable' => is_writable($cacheDir),
    ], 'no-store');
}

if ($accountId === '' || $apiKey === '') {
    respond(503, ['error' => 'Listings are temporarily unavailable.', 'reason' => 'not_configured']);
}

rate_limit($cacheDir);

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------

try {
    switch ($action) {
        case 'listings':
            $start = opt_date('start');
            $end = opt_date('end');
            $guests = opt_int('guests', 1, 50);
            if (($start === null) !== ($end === null)) {
                respond(400, ['error' => 'Both start and end dates are needed.']);
            }
            if ($start !== null) {
                check_range($start, $end, 365);
            }
            $query = ['limit' => 200];
            if ($start !== null) {
                $query['availabilityDateStart'] = $start;
                $query['availabilityDateEnd'] = $end;
            }
            if ($guests !== null) {
                $query['availabilityGuestNumber'] = $guests;
            }
            $key = 'listings_' . md5(json_encode($query));
            $data = cached($key, $start !== null ? CALENDAR_TTL : LISTINGS_TTL, function () use ($query) {
                $res = hostaway('GET', '/listings?' . http_build_query($query));
                $out = [];
                foreach ($res['result'] ?? [] as $l) {
                    $out[] = card($l);
                }
                return ['listings' => $out];
            });
            respond(200, $data, 'public, max-age=120');

        case 'listing':
            $id = req_id();
            $data = cached("listing_$id", LISTING_TTL, function () use ($id) {
                $res = hostaway('GET', "/listings/$id?includeResources=1");
                if (empty($res['result'])) {
                    throw new HttpError(404, 'Property not found.');
                }
                return ['listing' => detail($res['result'])];
            });
            respond(200, $data, 'public, max-age=120');

        case 'calendar':
            $id = req_id();
            $start = req_date('start');
            $end = req_date('end');
            check_range($start, $end, 400, true);
            $data = cached("calendar_{$id}_{$start}_{$end}", CALENDAR_TTL, function () use ($id, $start, $end) {
                $res = hostaway('GET', "/listings/$id/calendar?" . http_build_query(['startDate' => $start, 'endDate' => $end]));
                $days = [];
                foreach ($res['result'] ?? [] as $d) {
                    $days[] = [
                        'date' => (string)($d['date'] ?? ''),
                        'available' => !empty($d['isAvailable']),
                        'price' => isset($d['price']) ? (float)$d['price'] : null,
                        'minStay' => isset($d['minimumStay']) ? (int)$d['minimumStay'] : null,
                        'closedOnArrival' => !empty($d['closedOnArrival']),
                        'closedOnDeparture' => !empty($d['closedOnDeparture']),
                    ];
                }
                return ['days' => $days];
            });
            respond(200, $data, 'public, max-age=60');

        case 'quote':
            $id = req_id();
            $start = req_date('start');
            $end = req_date('end');
            $guests = opt_int('guests', 1, 50) ?? 1;
            check_range($start, $end, 365);
            $data = cached("quote_{$id}_{$start}_{$end}_$guests", QUOTE_TTL, function () use ($id, $start, $end, $guests) {
                $res = hostaway('POST', "/listings/$id/calendar/priceDetails", [
                    'startingDate' => $start,
                    'endingDate' => $end,
                    'numberOfGuests' => $guests,
                ]);
                $r = $res['result'] ?? [];
                $lines = [];
                foreach ($r['components'] ?? [] as $c) {
                    $amount = $c['total'] ?? $c['value'] ?? null;
                    if ($amount === null || (float)$amount == 0.0) {
                        continue;
                    }
                    $lines[] = [
                        'label' => (string)($c['title'] ?? $c['name'] ?? 'Other'),
                        'type' => (string)($c['type'] ?? ''),
                        'amount' => round((float)$amount, 2),
                    ];
                }
                return ['quote' => [
                    'total' => isset($r['totalPrice']) ? round((float)$r['totalPrice'], 2) : null,
                    'currency' => (string)($r['currency'] ?? $r['currencyCode'] ?? 'AED'),
                    'lines' => $lines,
                ]];
            });
            respond(200, $data, 'private, max-age=60');

        case 'prices':
            $data = cached('prices', PRICES_TTL, function () {
                $listings = hostaway('GET', '/listings?limit=200')['result'] ?? [];
                $start = date('Y-m-d');
                $end = date('Y-m-d', strtotime('+90 days'));
                $prices = [];
                foreach ($listings as $i => $l) {
                    if ($i > 0) {
                        usleep(700000); // stay under Hostaway's 15 requests / 10 s limit
                    }
                    $id = (int)$l['id'];
                    try {
                        $days = hostaway('GET', "/listings/$id/calendar?" . http_build_query(['startDate' => $start, 'endDate' => $end]))['result'] ?? [];
                    } catch (Throwable $e) {
                        continue;
                    }
                    $min = null;
                    foreach ($days as $d) {
                        if (!empty($d['isAvailable']) && isset($d['price']) && (float)$d['price'] > 0) {
                            $min = $min === null ? (float)$d['price'] : min($min, (float)$d['price']);
                        }
                    }
                    if ($min !== null) {
                        $prices[(string)$id] = $min;
                    }
                }
                return ['prices' => $prices, 'currency' => 'AED'];
            });
            respond(200, $data, 'public, max-age=600');

        default:
            respond(400, ['error' => 'Unknown action.']);
    }
} catch (HttpError $e) {
    respond($e->status, ['error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('[hostaway proxy] ' . $e->getMessage());
    respond(502, ['error' => 'Listings are temporarily unavailable. Please try again shortly.']);
}

// ---------------------------------------------------------------------------
// Shaping: only public fields leave this file
// ---------------------------------------------------------------------------

function listing_name(array $l): string
{
    $name = trim((string)($l['externalListingName'] ?? ''));
    return $name !== '' ? $name : trim((string)($l['name'] ?? ''));
}

function images(array $l): array
{
    $imgs = $l['listingImages'] ?? [];
    usort($imgs, fn($a, $b) => ((int)($a['sortOrder'] ?? 0)) <=> ((int)($b['sortOrder'] ?? 0)));
    $out = [];
    foreach ($imgs as $img) {
        if (!empty($img['url'])) {
            $out[] = ['url' => (string)$img['url'], 'caption' => trim((string)($img['caption'] ?? ''))];
        }
    }
    return $out;
}

function card(array $l): array
{
    $imgs = images($l);
    return [
        'id' => (int)$l['id'],
        'name' => listing_name($l),
        'city' => (string)($l['city'] ?? ''),
        'area' => (string)($l['state'] ?? ''),
        'bedrooms' => (int)($l['bedroomsNumber'] ?? 0),
        'bathrooms' => (float)($l['bathroomsNumber'] ?? 0),
        'beds' => (int)($l['bedsNumber'] ?? 0),
        'guests' => (int)($l['personCapacity'] ?? 0),
        'basePrice' => isset($l['price']) ? (float)$l['price'] : null,
        'currency' => (string)($l['currencyCode'] ?? 'AED'),
        'rating' => isset($l['averageReviewRating']) ? (float)$l['averageReviewRating'] : null,
        'images' => array_slice($imgs, 0, 5),
        'imageCount' => count($imgs),
        'amenities' => array_slice(amenities($l), 0, 8),
    ];
}

function amenities(array $l): array
{
    $out = [];
    foreach ($l['listingAmenities'] ?? [] as $a) {
        $name = trim((string)($a['amenityName'] ?? ''));
        if ($name !== '') {
            $out[] = $name;
        }
    }
    return array_values(array_unique($out));
}

function detail(array $l): array
{
    $base = card($l);
    $base['images'] = images($l);
    $base['amenities'] = amenities($l);
    return $base + [
        'description' => trim((string)($l['description'] ?? '')),
        'houseRules' => trim((string)($l['houseRules'] ?? '')),
        'roomType' => (string)($l['roomType'] ?? ''),
        // Rounded to ~100 m so the exact unit is not published.
        'lat' => isset($l['lat']) ? round((float)$l['lat'], 3) : null,
        'lng' => isset($l['lng']) ? round((float)$l['lng'], 3) : null,
        'minNights' => (int)($l['minNights'] ?? 1),
        'maxNights' => (int)($l['maxNights'] ?? 365),
        'checkInFrom' => isset($l['checkInTimeStart']) ? (int)$l['checkInTimeStart'] : null,
        'checkInUntil' => isset($l['checkInTimeEnd']) ? (int)$l['checkInTimeEnd'] : null,
        'checkOut' => isset($l['checkOutTime']) ? (int)$l['checkOutTime'] : null,
        'cleaningFee' => isset($l['cleaningFee']) ? (float)$l['cleaningFee'] : null,
        'cancellationPolicy' => (string)($l['cancellationPolicy'] ?? ''),
    ];
}

// ---------------------------------------------------------------------------
// Hostaway client
// ---------------------------------------------------------------------------

final class HttpError extends Exception
{
    public int $status;

    public function __construct(int $status, string $message)
    {
        parent::__construct($message);
        $this->status = $status;
    }
}

function hostaway(string $method, string $path, ?array $body = null, bool $retried = false): array
{
    global $apiBase;
    $token = access_token($retried);
    [$status, $json] = http($method, $apiBase . $path, [
        'Authorization: Bearer ' . $token,
        'Cache-control: no-cache',
    ], $body !== null ? json_encode($body) : null, 'application/json');

    if (($status === 401 || $status === 403) && !$retried) {
        return hostaway($method, $path, $body, true); // token expired or revoked: fetch a new one once
    }
    if ($status === 404) {
        throw new HttpError(404, 'Not found.');
    }
    if ($status === 429) {
        throw new HttpError(503, 'Busy right now. Please try again in a few seconds.');
    }
    if ($status < 200 || $status >= 300 || !is_array($json) || ($json['status'] ?? '') !== 'success') {
        $msg = is_array($json) ? (string)($json['message'] ?? '') : '';
        throw new RuntimeException("Hostaway $method $path -> HTTP $status $msg");
    }
    return $json;
}

function access_token(bool $forceNew): string
{
    global $accountId, $apiKey, $apiBase, $cacheDir;
    $file = "$cacheDir/token.json";
    if (!$forceNew && is_file($file)) {
        $t = json_decode((string)file_get_contents($file), true);
        if (!empty($t['token']) && ($t['expires'] ?? 0) > time() + 3600) {
            return (string)$t['token'];
        }
    }
    [$status, $json] = http('POST', "$apiBase/accessTokens", ['Cache-control: no-cache'], http_build_query([
        'grant_type' => 'client_credentials',
        'client_id' => $accountId,
        'client_secret' => $apiKey,
        'scope' => 'general',
    ]), 'application/x-www-form-urlencoded');
    if ($status !== 200 || empty($json['access_token'])) {
        throw new RuntimeException("Hostaway token request failed (HTTP $status). Check hostaway-config.php.");
    }
    $expires = time() + (int)($json['expires_in'] ?? 86400);
    write_file($file, json_encode(['token' => $json['access_token'], 'expires' => $expires]));
    return (string)$json['access_token'];
}

function http(string $method, string $url, array $headers, ?string $body, string $contentType): array
{
    $ch = curl_init($url);
    $opts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => array_merge($headers, ['Accept: application/json']),
    ];
    if ($body !== null) {
        $opts[CURLOPT_POSTFIELDS] = $body;
        $opts[CURLOPT_HTTPHEADER][] = 'Content-Type: ' . $contentType;
    }
    curl_setopt_array($ch, $opts);
    $raw = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    if ($raw === false) {
        throw new RuntimeException("Network error calling Hostaway: $err");
    }
    return [$status, json_decode((string)$raw, true)];
}

// ---------------------------------------------------------------------------
// Cache, rate limit, validation, output
// ---------------------------------------------------------------------------

function cached(string $key, int $ttl, callable $fn): array
{
    global $cacheDir;
    $file = "$cacheDir/" . preg_replace('/[^a-zA-Z0-9_-]/', '_', $key) . '.json';
    if (is_file($file) && filemtime($file) > time() - $ttl) {
        $data = json_decode((string)file_get_contents($file), true);
        if (is_array($data)) {
            return $data;
        }
    }
    // One visitor refreshes; others wait briefly instead of all calling Hostaway at once.
    $lock = fopen("$file.lock", 'c');
    if ($lock) {
        flock($lock, LOCK_EX);
        clearstatcache(true, $file);
        if (is_file($file) && filemtime($file) > time() - $ttl) {
            $data = json_decode((string)file_get_contents($file), true);
            if (is_array($data)) {
                flock($lock, LOCK_UN);
                fclose($lock);
                return $data;
            }
        }
    }
    try {
        $data = $fn();
        write_file($file, json_encode($data));
        return $data;
    } catch (Throwable $e) {
        // Hostaway down: serve the last good copy if there is one.
        if (is_file($file) && !($e instanceof HttpError && $e->status === 404)) {
            $stale = json_decode((string)file_get_contents($file), true);
            if (is_array($stale)) {
                return $stale;
            }
        }
        throw $e;
    } finally {
        if ($lock) {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }
}

function write_file(string $file, string $contents): void
{
    $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (@file_put_contents($tmp, $contents) !== false) {
        @chmod($tmp, 0600);
        @rename($tmp, $file);
    }
}

function rate_limit(string $cacheDir): void
{
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $file = "$cacheDir/rl_" . md5($ip . date('YmdHi'));
    $count = is_file($file) ? (int)file_get_contents($file) + 1 : 1;
    @file_put_contents($file, (string)$count);
    if ($count > RATE_LIMIT_PER_MIN) {
        header('Retry-After: 60');
        respond(429, ['error' => 'Too many requests. Please wait a minute.']);
    }
    if (mt_rand(1, 200) === 1) { // occasional cleanup of old counters
        foreach (glob("$cacheDir/rl_*") ?: [] as $f) {
            if (filemtime($f) < time() - 300) {
                @unlink($f);
            }
        }
    }
}

function req_id(): int
{
    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if ($id === false) {
        respond(400, ['error' => 'Invalid property id.']);
    }
    return $id;
}

function opt_date(string $name): ?string
{
    $v = (string)($_GET[$name] ?? '');
    if ($v === '') {
        return null;
    }
    $d = DateTime::createFromFormat('!Y-m-d', $v);
    if (!$d || $d->format('Y-m-d') !== $v) {
        respond(400, ['error' => "Invalid $name date. Use YYYY-MM-DD."]);
    }
    return $v;
}

function req_date(string $name): string
{
    $v = opt_date($name);
    if ($v === null) {
        respond(400, ['error' => "Missing $name date."]);
    }
    return $v;
}

function opt_int(string $name, int $min, int $max): ?int
{
    if (!isset($_GET[$name]) || $_GET[$name] === '') {
        return null;
    }
    $v = filter_var($_GET[$name], FILTER_VALIDATE_INT, ['options' => ['min_range' => $min, 'max_range' => $max]]);
    if ($v === false) {
        respond(400, ['error' => "Invalid $name."]);
    }
    return $v;
}

function check_range(string $start, string $end, int $maxDays, bool $allowSameDay = false): void
{
    $s = strtotime($start);
    $e = strtotime($end);
    $today = strtotime(date('Y-m-d'));
    if ($e < $s || (!$allowSameDay && $e === $s)) {
        respond(400, ['error' => 'Check-out must be after check-in.']);
    }
    if ($s < $today - 86400) {
        respond(400, ['error' => 'Dates must not be in the past.']);
    }
    if (($e - $s) / 86400 > $maxDays) {
        respond(400, ['error' => "Date range too long (max $maxDays days)."]);
    }
}

function respond(int $status, array $body, string $cache = 'no-store'): void
{
    http_response_code($status);
    header('Cache-Control: ' . ($status === 200 ? $cache : 'no-store'));
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}
