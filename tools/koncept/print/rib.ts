import fs from 'node:fs';
import { sideRibbonSvg } from '../tools/print/parts/boards/emblem';
for (const [w, side] of [['КОМПАНИЯ', 'company'], ['ПИРАТЫ', 'pirates']] as const) {
  const r = sideRibbonSvg(w, side as any, 50, 10, { id: 'r' + side, size: 13 } as any);
  const b = r.box; fs.writeFileSync(`/home/user/bortom-k-bortu/report/koncept/assets/rib-${side}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x - .5} ${b.y - .5} ${b.w + 1.5} ${b.h + 1.5}">${r.svg}</svg>`);
  console.log(side, b);
}
