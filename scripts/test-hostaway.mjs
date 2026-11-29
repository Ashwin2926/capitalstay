// Checks the Hostaway credentials in .env: gets an access token, then lists a few listings.
// Usage: node --env-file=.env scripts/test-hostaway.mjs
const { HOSTAWAY_ACCOUNT_ID: id, HOSTAWAY_API_KEY: key } = process.env;
const API = 'https://api.hostaway.com/v1';

if (!id || !key) {
  console.error('Missing HOSTAWAY_ACCOUNT_ID or HOSTAWAY_API_KEY in .env');
  process.exit(1);
}

const tokenRes = await fetch(`${API}/accessTokens`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cache-control': 'no-cache' },
  body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: key, scope: 'general' }),
});
const tokenBody = await tokenRes.json().catch(() => ({}));
if (!tokenRes.ok || !tokenBody.access_token) {
  console.error(`Token request failed (HTTP ${tokenRes.status}):`, tokenBody.message || tokenBody.error || tokenBody);
  console.error('Check the Account ID and API key are correct and the key is still active.');
  process.exit(1);
}
console.log(`✓ Access token received (expires in ${Math.round(tokenBody.expires_in / 86400)} days)`);

const listRes = await fetch(`${API}/listings?limit=5`, {
  headers: { Authorization: `Bearer ${tokenBody.access_token}`, 'Cache-control': 'no-cache' },
});
const list = await listRes.json().catch(() => ({}));
if (!listRes.ok || list.status !== 'success') {
  console.error(`Listings request failed (HTTP ${listRes.status}):`, list.message || list);
  process.exit(1);
}
console.log(`✓ Listings OK: ${list.count ?? list.result.length} total. First ${list.result.length}:`);
for (const l of list.result) {
  console.log(`  - [${l.id}] ${l.name} | ${l.city ?? ''} | ${l.personCapacity ?? '?'} guests | base ${l.price ?? '?'} ${l.currencyCode ?? ''}`);
}
