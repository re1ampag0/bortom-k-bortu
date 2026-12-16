// «Фичи онлайн 2», item 6: the site installed on a phone (public/manifest.webmanifest, public/sw.js). The service
// worker only in the production build: not in `npm run dev`, not in the e2e build (mode «e2e»: Playwright's routes
// do not see what a service worker answers), so only e2e/pwa.spec.ts, which builds the site itself, checks it.
export function registerPwa(): void {
  if (!import.meta.env.PROD || import.meta.env.MODE === 'e2e') return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const go = () => void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
}
