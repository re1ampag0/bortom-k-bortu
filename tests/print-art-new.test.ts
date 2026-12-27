// New card pictures (tools/print/art-new.ts): 102 drawings with names of their own, a PNG of the right size is taken
// by the slug or the Russian name, anything else stops the build.
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ART_NEW_DIR, drawingNames, findNewArt, newArtSvg } from '../tools/print/art-new';
import { slug } from '../tools/print/layout';

const dirs: string[] = [];
/** a folder with files that are only a PNG header of the given size */
const folder = (files: Record<string, [number, number] | string>) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'art-new-'));
  dirs.push(d);
  for (const [name, v] of Object.entries(files)) {
    let b: Buffer;
    if (typeof v === 'string') b = Buffer.from(v);
    else {
      b = Buffer.alloc(33);
      b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(0x0d0a1a0a, 4); b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1');
      b.writeUInt32BE(v[0], 16); b.writeUInt32BE(v[1], 20);
    }
    fs.writeFileSync(path.join(d, name), b);
  }
  return d;
};
afterAll(() => dirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));

describe('print: new card pictures', () => {
  it('102 drawings, their file names do not collide and are all listed in art-new/README.md', () => {
    const names = drawingNames(), readme = fs.readFileSync(path.join(ART_NEW_DIR, 'README.md'), 'utf8');
    expect(names.length).toBe(102);
    expect(new Set(names.map(slug)).size).toBe(names.length);
    for (const n of names) expect(readme).toContain(`| ${n} | ${slug(n)}.png |`);
  });

  it('takes a file named by the slug or by the Russian name, also a decomposed «й»', () => {
    const d = folder({ 'yadra.png': [1200, 1680], ['Бросить якорь.png']: [1200, 1680], ['Голодный кракен и чайка.md']: 'notes' });
    const found = findNewArt(d);
    expect([...found.keys()].sort()).toEqual(['Бросить якорь', 'Ядра']);
    const nfd = drawingNames().find(n => n.includes('й'))!;
    expect([...findNewArt(folder({ [nfd.normalize('NFD') + '.png']: [1200, 1680] })).keys()]).toEqual([nfd]);
  });

  it('stops on a wrong name, size, format or a second file for one card', () => {
    expect(() => findNewArt(folder({ 'yadro.png': [1200, 1680] }))).toThrow(/нет карты/);
    expect(() => findNewArt(folder({ 'yadra.png': [1000, 1400] }))).toThrow(/1000×1400/);
    expect(() => findNewArt(folder({ 'yadra.jpg': 'x' }))).toThrow(/нужен PNG/);
    expect(() => findNewArt(folder({ 'yadra.png': 'not a png at all, long enough' }))).toThrow(/PNG/);
    expect(() => findNewArt(folder({ 'yadra.png': [1200, 1680], ['Ядра.png']: [1200, 1680] }))).toThrow(/уже есть/);
  });

  it('wraps the picture in the box of a drawn scene', () => {
    const d = folder({ 'yadra.png': [1200, 1680] });
    expect(newArtSvg(findNewArt(d).get('Ядра')!)).toMatch(/viewBox="0 0 200 280".*data:image\/png;base64,iVBOR/);
  });

  it('a folder that is not there gives no new pictures', () => {
    expect(findNewArt(path.join(os.tmpdir(), 'art-new-none')).size).toBe(0);
  });
});
