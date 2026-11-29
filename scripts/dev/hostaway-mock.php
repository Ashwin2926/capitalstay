<?php
// Fake Hostaway API for local development and screenshots (no real key needed).
// Started by `npm run dev:mock`. Listing names, ids and photo links mirror the real account;
// availability, prices and descriptions are made up.
header('Content-Type: application/json');
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
function out($c, $b) { http_response_code($c); echo json_encode($b); exit; }
if ($uri === '/v1/accessTokens') out(200, ['access_token' => 'dev-token', 'expires_in' => 63072000]);
if (($_SERVER['HTTP_AUTHORIZATION'] ?? '') !== 'Bearer dev-token') out(403, ['status' => 'fail']);

$S3 = 'https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/157619-';
$L = [
 [389019, 'Capital Stay | 2 Bed Apt |  The Address Fujairah', 'Fujairah', 3, 3, 5, 1324, ['389019-M--XMUE7O7eCd-9I3dv01UEiYsryVwU4E59U5EEVDy3k-681c930d252a5','389019-4GLoU06j33KZw9yHtlYWDNjBedD7j399JGcMJqBM-ms-681c930bba54e','389019---wPEBOhUCM50PPQuRmk7zU6YjndHcoECZtrYSzgYyIY-681c930a7bf1e'], 40, 56, 25.4769796, 56.361586],
 [389021, 'Capital Stay - 2 Bed Apt-The Address Fujairah', 'Fujairah', 3, 3, 5, 1234, ['389021-imkmSDlMUiWFGyXxnY1--U4F6ORe7gwGvKfQlxWWS9dE-681c92d14c3bd','389021-ZSNIp1ZxSSxzhrDbHLbZK9iIHalzynJ1vil3g-RLj9w-681ca12da0b48','389021-LQQmcD2tZYyfBJ6hl09b-ppTtpFMpOYM5-1g7SE-ejU-681c92cb19640'], 52, 56, 25.4769, 56.3615],
 [389023, 'Captal Stay | 2 Apt | The Address Fujairah', 'Fujairah', 3, 2, 5, 1765, ['389023-g0nLdQr7rpfHQXmPH8QzCaR--fDmPnJ7Slki8kF01SIA-681c92b34e148','389023-Mw4Vi0D-RDqQAyONDizhS97l5kAdouLBjpneVFPZvps-681c92ac3f800','389023-Bp6FSdXpcOZPS-ZsOFi7J4ikAmwReHeW2RwCuIfNBSg-681c92a53a026'], 53, 53, 25.4769, 56.3615],
 [389025, 'Capital Stay - Studio Apt in Al Zahia Sharjah', 'Sharjah', 1, 1, 2, 265, ['389025--PYBDu357TqYLjO3wOiDBVrkzNFCfNCybU5JwjdKH0A-681c91f65aca4','389025-bPsleiivW4zHqHeyNiZIQBDw1VZYxsKkGobRwOOFv2k-681c91f02f72d','389025-jiBFCMQr5lodaZXM8oKNYdTvEAzsIq4mGduWso3RiCY-681ca0f5e4935'], 54, 37, 25.2833, 55.4842],
 [389028, 'Cozy 1 Bed Apt in Azizi Riviera Dubai-Capital Stay', 'Dubai', 1, 1, 4, 1000, ['389028-L7K18EgUN4aqR3sy0tiXQW25OutzyKg40W7ZwB2e-MY-681c914c23211','389028-NsGEFFLmQuT1uVYy7sanaCarG3Y4lc03gQhSg-Rlzos-681c9149a3c5a','389028-1yFT3Nyh1iOADmuc2bSkXZ3aREievT8w--n6jNmuY28M-681c9144b9aff'], 37, 38, 25.1726, 55.3089],
 [389031, 'Capital Stay - Cozy Studio in Liwan Dubai', 'Dubai', 1, 1, 2, 2000, ['389031-k3OLeuJlrI7NgvZrKNZtXUg3VchRewsDYqQi3Tneoto-681c90cb7902f','389031-tTbD-Grq9GFy6h7fFCWrDXK96fWoYx4rdzkUGZgH2HM-681c90c7949ab','389031-qRbjlf3j5pKYVoeZMHVp13fHAchx3kxdKv9dGdlWTgI-681c90c682185'], 37, 39, 25.1015, 55.3797],
 [389032, 'Captal Stay | 2 Apt | The Address Fujairah', 'Fujairah', 2, 2, 4, 1000, ['389032-fIJRCZrlu2cH--jGhyXC0DH4bym8eNPS--LaKctbOjeIY-681cadb6a2a91','389032-pIeZnBk71GAdYf5MNP8Vrbq7uh1JoeF47mQBoqV2XLY-681c90c122008','389032-NYLsF--PQ1K9ZPbJACmcy5o1PMQp19IqrS9QSS1t2C00-681c90bc7553f'], 58, 52, 25.4769, 56.3615],
 [389035, 'Luxury Beachfront 3 Bed Apt in Dubai JBR', 'Dubai', 4, 4, 6, 8000, ['389035---dWKfdelz1JE4WJIzsk8R2U4iq87bFgBPOBDZSxxTk8-681c8f9d2937c','389035-RUReBu0OUKPlplvU7GhzhpVJsw0pmlWOQrDtLlTNNpA-681ca08d7885b','389035-kwN9yfcnoZl9qSI--vyr82I7OdXew050RpZ8ACy4EPCc-681ca08bd748b'], 73, 31, 25.0783, 55.1336],
 [401860, 'Luxury 3BR with Burj Khalifa Views - Address Opera', 'Dubai', 3, 2, 6, 10000, ['401860-9tC-iesG7CyEWahIGqsjetWenFdbF-pG3PImxWUJGmE-684a7b87ac2ad','401860-HRKF5VnKLLNx922m4I9HJfWkod--BQppQv3bCUkWlhL8-684a8b2784bc5','401860-ijvM79xza8XV5MS0znWF6j5A7Fovd9fB1hCZLvbkZZs-684a8b263d46b'], 68, 41, 25.1944, 55.2745],
 [417170, 'Cozy Studio in Azizi Riviera - Pool View', 'Dubai', 1, 1, 3, 300, ['417170-ndqChe0HRsVJOUbd3h7s3UFtGxDikyIDxOhHDY79u8k-688d0186d54b6','417170-j-1GrsZdngV5b8QaauyQ4zi1b0qnQf9RXzYoKs5sP2M-688d018534419','417170-fYvx4mpAqgL0JYmfVYz9yC67F7ukWDH3XSfM0uIcrOg-688d0183bbe29'], 35, 38, 25.1726, 55.3089],
 [431311, 'Stylish Apartment in La Mer Dubai – Capital Stay', 'Dubai', 2, 3, 4, 5000, ['431311-ZKEoX49c2J3vEMz--v-7bXDM3540R-vaPK8fA8iG1AwU-68c01eac1e481','431311-2BowT3tk2khJT47zpv-7sDh3yMCvFo4GhRhL63yi7Fw-68c01eaac1f82','431311-WTH8Jp-qjZ76LfgB1uGej3u5tDA8R5dzKrzq1OuVMB4-68c01ea95b006'], 46, 28, 25.2283, 55.2536],
 [439751, 'Capital Stay - 1 Bed Apt in MBR City', 'Dubai', 1, 1, 4, 3000, ['439751-WwXa-kHUiyysHKxfstl7ai5fXvIFE7-eh9RAYdE5lt4-68e3dab740978','439751--PlKyZNKdbo--gxkj4DMWWgoCCN0fM8IPR6qnZIUVyb0-68e3dab639757','439751-tXbzPDMHUyrlpupm3--XtfnftURZFi9R--uPhoqincldw-68e3dab525424'], 23, 38, 25.1667, 55.3017],
 [444184, 'Luxurious 1BR Retreat | Stylish Stay in Meydan', 'Dubai', 1, 1, 4, 1000, ['444184-sRhVR-t4DFbWQrX9o83dDlOpU2Hwcs1YD5uY-KxlCNo-68f5ecce54c33','444184-WlSAKpenZH--BqFm82HNA5Q5HqrQ2OC-kN--0bN7JVank-68f5f3d88645f','444184-5mkHP--5KTyR2Lfgp4cWOj71AlJMSXkZtYkh4MtLO4W0-68f5f3d9a9b7d'], 35, 46, 25.1595, 55.3004],
 [570953, 'Luxurious 1B Apt in Ocean Heights Dubai Marina', 'Dubai', 1, 1, 4, 800, ['570953-TLH---dUfV54tfuuRhgf05--kw8nnqBisq-pU09RuWDls-6a58ba26376a6','570953-mOpdisOlqllHXfPEjJaUrI9QH0xU0Uc9hPgpXrEyEVc-6a58ba259060c','570953-0IH--x55KahFQQPWdNIWN6GUlsJYt2RtH4QneA6xwy2w-6a58ba24ec455'], 59, 44, 25.0912, 55.1468],
 [605728, 'Cozy Studio in JVC | Dubai South', 'Dubai', 0, 1, 2, 500, ['605728-s0rSQfM0oHnqT2RZNTWj16JvEaAhRpcY3rMxMNZeov0-6ad8b0f11fce9','605728-CnVl-P1fTVa3HjH62zRnzkmnRy4rj1dhxg6ZO4DlR2c-6ad8b7e20b2b6'], 44, 15, 25.0606, 55.2093],
];
$AMEN = ['Swimming pool','Kitchen','Air conditioning','Washing Machine','Internet','Wireless','Free parking','Gym','Smart TV','Balcony','Iron','Hair dryer','Coffee maker','Microwave','Dishwasher','Towels','Linens','Elevator','Beach access','Shampoo','Workspace','Dryer','Oven','Hot water','Kettle','Refrigerator','Wardrobe','Essentials','Smoke detector','First aid kit'];

function rnd($seed) { return (crc32((string)$seed) % 1000) / 1000; }
function listingJson($l, $AMEN, $S3) {
  [$id, $name, $city, $bd, $ba, $g, $price, $imgs, $imgCount, $amenCount, $lat, $lng] = $l;
  $images = [];
  for ($i = 0; $i < min($imgCount, 12); $i++) $images[] = ['url' => $S3 . $imgs[$i % count($imgs)], 'caption' => '', 'sortOrder' => $i + 1];
  $amen = array_map(fn($a) => ['amenityName' => $a], array_slice($AMEN, 0, min($amenCount, count($AMEN))));
  return ['id' => $id, 'name' => $name, 'externalListingName' => '', 'city' => $city, 'state' => $city, 'bedroomsNumber' => $bd, 'bathroomsNumber' => $ba, 'bedsNumber' => max(1, $bd), 'personCapacity' => $g, 'price' => $price, 'currencyCode' => 'AED',
    'listingImages' => $images, 'listingAmenities' => $amen,
    'description' => "Welcome to your home away from home. This bright, fully furnished apartment pairs hotel-style comfort with the space of a real home: a fully equipped kitchen, fast Wi-Fi and a comfortable living area that opens onto views of the city.\n\nThe building offers a swimming pool, gym and 24-hour security, with cafés, supermarkets and public transport a short walk away.\n\nWhether you are here for a weekend escape or a longer working stay, our team takes care of everything: professional cleaning, fresh linen and towels, and a host on call around the clock.",
    'houseRules' => "No smoking inside the apartment.\nNo parties or events.\nQuiet hours from 10 PM to 8 AM.\nPlease treat the home as your own.",
    'lat' => $lat, 'lng' => $lng, 'minNights' => $id === 401860 ? 3 : 1, 'maxNights' => 365, 'checkInTimeStart' => 15, 'checkInTimeEnd' => 23, 'checkOutTime' => 11, 'cleaningFee' => 280, 'cancellationPolicy' => 'moderate',
    'ownerEmail' => 'private@example.com', 'address' => 'private'];
}
function cal($l, $start, $end) {
  [$id, , , , , , $price] = $l;
  $base = $price > 2500 ? $price / 6 : $price * 0.6;
  $days = [];
  for ($d = $start; $d <= $end; $d = date('Y-m-d', strtotime("$d +1 day"))) {
    $r = rnd("$id-$d-" . intdiv((int)date('z', strtotime($d)), 4));
    $w = (int)date('N', strtotime($d));
    $days[] = ['date' => $d, 'isAvailable' => $r > 0.3 ? 1 : 0, 'status' => $r > 0.3 ? 'available' : 'reserved',
      'price' => round($base * ($w >= 5 ? 1.25 : 1) * (0.9 + rnd("p$id$d") * 0.25)), 'minimumStay' => $id === 401860 ? 3 : 1, 'closedOnArrival' => 0, 'closedOnDeparture' => 0];
  }
  return $days;
}
$byId = []; foreach ($L as $l) $byId[$l[0]] = $l;

if ($uri === '/v1/listings') {
  $res = [];
  foreach ($L as $l) {
    if (!empty($_GET['availabilityDateStart'])) {
      $days = cal($l, $_GET['availabilityDateStart'], date('Y-m-d', strtotime($_GET['availabilityDateEnd'] . ' -1 day')));
      if (array_filter($days, fn($d) => !$d['isAvailable'])) continue;
      if (!empty($_GET['availabilityGuestNumber']) && $l[5] < (int)$_GET['availabilityGuestNumber']) continue;
    }
    $res[] = listingJson($l, $AMEN, $S3);
  }
  out(200, ['status' => 'success', 'result' => $res, 'count' => count($res)]);
}
if (preg_match('#^/v1/listings/(\d+)$#', $uri, $m)) { if (!isset($byId[(int)$m[1]])) out(404, ['status' => 'fail']); out(200, ['status' => 'success', 'result' => listingJson($byId[(int)$m[1]], $AMEN, $S3)]); }
if (preg_match('#^/v1/listings/(\d+)/calendar$#', $uri, $m)) { if (!isset($byId[(int)$m[1]])) out(404, ['status' => 'fail']); out(200, ['status' => 'success', 'result' => cal($byId[(int)$m[1]], $_GET['startDate'], $_GET['endDate'])]); }
if (preg_match('#^/v1/listings/(\d+)/calendar/priceDetails$#', $uri, $m)) {
  $b = json_decode(file_get_contents('php://input'), true);
  $days = cal($byId[(int)$m[1]], $b['startingDate'], date('Y-m-d', strtotime($b['endingDate'] . ' -1 day')));
  $base = array_sum(array_column($days, 'price'));
  $vat = round(($base + 280) * 0.05, 2);
  out(200, ['status' => 'success', 'result' => ['totalPrice' => $base + 280 + $vat, 'currency' => 'AED', 'components' => [['title' => 'Base rate', 'total' => $base, 'type' => 'price'], ['title' => 'Cleaning fee', 'total' => 280], ['title' => 'VAT / GST', 'total' => $vat]]]]);
}
out(404, ['status' => 'fail']);
