import { useEffect, useState } from 'react';
import { useLookV3 } from './lookV3';

// The ship window's deck art carries nail heads (small <circle> pairs at the plank ends); in the new look they sat under
// the motto and the feature texts. The same drawing without them: fetched once, the circles cut out, kept as a blob URL.
const cache = new Map<string, Promise<string>>();
const done = new Map<string, string>();

export function naillessUrl(url: string): Promise<string> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((svg) => URL.createObjectURL(new Blob([svg.replace(/<circle\b[^>]*\/>/g, '')], { type: 'image/svg+xml' })))
      .catch(() => url)
      .then((u) => (done.set(url, u), u));
    cache.set(url, p);
  }
  return p;
}

/** In the new look: the nail-free copy of `url` (null while it is being made). In the classic look: `url` itself. */
export function useNailless(url: string | undefined): string | null | undefined {
  const v3 = useLookV3();
  const [, bump] = useState(0);
  useEffect(() => {
    if (!v3 || !url || done.has(url)) return;
    let live = true;
    void naillessUrl(url).then(() => live && bump((n) => n + 1));
    return () => {
      live = false;
    };
  }, [v3, url]);
  if (!v3 || !url) return url;
  return done.get(url) ?? null;
}
