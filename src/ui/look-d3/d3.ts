// The direction d3 «Живое море» (wave 4, window «Анимации», branch look/d3-sea): the whole screen is the sea of the battle,
// the four ships of the game sail on it big, and the interface is thin glass and brass along the edges. Only behind the
// address «?look=d3» (src/ui/look/look.ts); the current look and v3 are untouched. The still pictures are drawn by
// tools/look-d3/render.mjs with the kit of the print scenes (one golden sun low in the left of the sky).
import geo from './art/ships.json';
import './d3.css';

export { isLookD3 } from '../look/look';

/** The look d3 is on now: read from <html data-look> (cheap; for measures outside React). */
export const d3Now = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.look === 'd3';

export type D3Kind = 'pearl' | 'revenge' | 'endeavour' | 'dutch';
export const D3_KIND: Record<string, D3Kind> = { Ж: 'pearl', М: 'revenge', И: 'endeavour', Г: 'dutch' };

const ART = import.meta.glob('./art/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const d3Art = (name: string): string => ART[`./art/${name}.webp`] ?? '';

/** The sprite of a ship: its kind, which way its bow looks (far row — to the right) and whether its sails are torn. */
export function shipSprite(code: string, far: boolean, torn: boolean): string {
  const kind = D3_KIND[code];
  return kind ? d3Art(`ship-${kind}${far ? '-r' : ''}${torn ? '-torn' : ''}`) : '';
}

export interface ShipGeo {
  bow: number; stern: number;
  hull: [number, number, number, number];
  ports: number; deck: number; waterline: number;
  sails: [number, number, number, number];
  masts: number[]; top: number; x0: number; x1: number;
}
/** The places on a ship sprite (shares of its 300 × 270 box) — the points of the effects and the marks of damage. */
export function shipGeo(code: string, far: boolean): ShipGeo | null {
  const kind = D3_KIND[code];
  return kind ? ((geo.ships as unknown as Record<string, ShipGeo>)[`${kind}${far ? '-r' : ''}`] ?? null) : null;
}
export const SHIP_BOX = geo.box;
