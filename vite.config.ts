import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { COMPLETE_PROPERTY_DATA } from './src/components/lib/locations';
import { stayPath } from './src/lib/stays/areas';
import Sitemap from 'vite-plugin-sitemap';

// Where /api/hostaway.php is served from during `npm run dev`.
// Defaults to the live site; set HOSTAWAY_PROXY_TARGET=http://127.0.0.1:8902 to use the local mock (npm run dev:mock).
const apiTarget = process.env.HOSTAWAY_PROXY_TARGET || 'https://capitalstayuae.com';

// Location landing pages, at the address the app actually serves.
const locationRoutes = Object.keys(COMPLETE_PROPERTY_DATA).map((key) => `/luxury-apartments-in-${key}`);

const staticRoutes = [
  '/stays',
  '/services',
  '/team',
  '/news',
  '/landlord-services/property-management',
  '/landlord-services/furnishing-solutions',
];

// Property pages come from the live listings. If the site or Hostaway can't be reached at build time,
// the sitemap is still written without them.
async function stayRoutes(): Promise<string[]> {
  try {
    const res = await fetch('https://capitalstayuae.com/api/hostaway.php?action=listings', { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { listings?: { id: number; name: string }[] };
    return (body.listings ?? []).map((l) => stayPath(l));
  } catch (e) {
    console.warn(`[sitemap] property pages skipped: ${(e as Error).message}`);
    return [];
  }
}

// https://vite.dev/config/
export default defineConfig(async ({ command }) => ({
  plugins: [react(), tailwindcss(),
    Sitemap({
      hostname: 'https://capitalstayuae.com',
      dynamicRoutes: [...new Set([...staticRoutes, ...locationRoutes, ...(command === 'build' ? await stayRoutes() : [])])],
      // This creates a clean sitemap.xml in your /dist folder on build
      generateRobotsTxt: true,
      readable: true,
    }),
  ],
  server: {
    proxy: {
      '/api': { target: apiTarget, changeOrigin: true, secure: true },
    },
  },
  preview: {
    proxy: {
      '/api': { target: apiTarget, changeOrigin: true, secure: true },
    },
  },
}))
