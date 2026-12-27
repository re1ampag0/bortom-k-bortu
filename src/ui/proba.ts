// The «Пробы» that change only the site (src/engine/proby.ts): on when the game was set up with them, or when the address
// names them — then in any game of this device (a loaded one, a room of another player, the show of the bots).
import type { GameState } from '../engine/state';
import { urlProby } from './seed';

export type SiteProba = 'sayt' | 'zhurnal' | 'legenda-ryadom';

let fromUrl: string[] | null = null;
export const siteProba = (s: Pick<GameState, 'proby'>, id: SiteProba): boolean => !!s.proby?.includes(id) || (fromUrl ??= urlProby() ?? []).includes(id);
