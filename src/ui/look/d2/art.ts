// The art of d2 «Морская карта» (src/ui/art/d2): the ships of the Scheme are the printed set's ships (kit ship.cjs, day,
// scripts/art-d2-tokens.cjs); the sheet of the table is the print chart (tools/print/map/chart.ts, style «endeavour»); the
// boards lie on the print boards' charts; a sunk ship is the print's wreck scene.
import pearl from '../../art/d2/ship-pearl.webp';
import revenge from '../../art/d2/ship-revenge.webp';
import endeavour from '../../art/d2/ship-endeavour.webp';
import dutch from '../../art/d2/ship-dutch.webp';
import wPearl from '../../art/d2/wreck-pearl.webp';
import wRevenge from '../../art/d2/wreck-revenge.webp';
import wEndeavour from '../../art/d2/wreck-endeavour.webp';
import wDutch from '../../art/d2/wreck-dutch.webp';

export const D2_SHIP = { pearl, revenge, endeavour, dutch } as const;
export const D2_WRECK = { pearl: wPearl, revenge: wRevenge, endeavour: wEndeavour, dutch: wDutch } as const;
