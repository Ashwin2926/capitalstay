// Sends booking-funnel events to Google Analytics when it is loaded (and consented); otherwise a no-op.
export function track(event: string, params: Record<string, unknown> = {}) {
  try {
    if (typeof window !== "undefined" && typeof window.gtag === "function") {
      window.gtag("event", event, params);
    }
  } catch {
    /* analytics must never break the page */
  }
}
