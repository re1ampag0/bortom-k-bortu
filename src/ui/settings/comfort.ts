// The switches of the conveniences of «Фичи онлайн 2» (src/net/comfort.ts) for both settings sheets.
import { useState } from 'react';
import { COMFORT_FIELDS, loadComfort, saveComfort, type Comfort } from '../../net/comfort';

export { COMFORT_FIELDS };

export function useComfort(): [Comfort, (key: keyof Comfort, on: boolean) => void] {
  const [c, setC] = useState<Comfort>(loadComfort);
  const set = (key: keyof Comfort, on: boolean) => {
    const next = { ...loadComfort(), [key]: on };
    saveComfort(next);
    setC(next);
  };
  return [c, set];
}
