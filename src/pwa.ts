/**
 * Service worker registration. Kept out of main.tsx so tests can import the app
 * without touching navigator APIs.
 */
export function registerServiceWorker(): void {
  if (import.meta.env.DEV) return;
  if (!('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Offline caching is an enhancement — the app still works without it.
    });
  });
}
