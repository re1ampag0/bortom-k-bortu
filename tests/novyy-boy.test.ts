// «Новый бой», public/novyy-boy/: a built page of its own. It must play by the rules of this repository, hold every
// file it names, stay out of the site's offline copies and carry nothing private.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { siteFile } from '../scripts/site-files';
// @ts-expect-error a plain script without types
import { check } from '../scripts/novyy-dvig.mjs';

const DIR = 'public/novyy-boy';
const read = (f: string) => readFileSync(join(DIR, f), 'utf8');
const files = (readdirSync(DIR, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, '/')).filter((f) => statSync(join(DIR, f)).isFile());
const code = files.filter((f) => /\.(?:js|css|html|md|json)$/.test(f));

describe('novyy-boy', () => {
  it('plays by the rules and the data of this repository (if not: npm run novyy)', async () => {
    expect(await check()).toEqual([]);
  });

  it('has a face for every card of the decks', () => {
    const boy = read(files.find((f) => /^boy\./.test(f))!);
    const slugs = boy.slice(boy.indexOf('window.LITSA'), boy.indexOf('ris:', boy.indexOf('window.LITSA')));
    const data = JSON.parse(readFileSync('data/game-data.json', 'utf8')) as { decks: Record<string, { name: string }[]> };
    const names = new Set(Object.values(data.decks).flatMap((d) => d.map((c) => c.name)));
    expect([...names].filter((n) => !slugs.includes(`"${n}"`) && !slugs.includes(`${n}:`))).toEqual([]);
  });

  it('holds every file it names', () => {
    const named = new Set(code.filter((f) => /\.(?:js|css|html)$/.test(f)).flatMap((f) => read(f).match(/\b(?:[rzf]\/[\w-]+\.[0-9a-f]{8}\.\w+|(?:more|boy|dvig|dannye|shadery|stil)\.[0-9a-f]{10}\.(?:js|css))/g) ?? []));
    expect(named.size).toBeGreaterThan(500);
    expect([...named].filter((f) => !existsSync(join(DIR, f)))).toEqual([]);
  });

  it('is not kept for offline by the site', () => {
    expect(files.filter((f) => siteFile(`novyy-boy/${f}`))).toEqual([]);
    expect(readFileSync('public/sw.js', 'utf8')).toContain("path.startsWith(`${NEW_SCREEN}/`)");
  });

  it('is under 90 MB and carries no paths, mail or keys', () => {
    expect(files.reduce((n, f) => n + statSync(join(DIR, f)).size, 0)).toBeLessThan(90e6);
    const PRIVATE = /\/home\/|\/tmp\/|[\w.+-]+@[\w-]+\.[a-z]{2,}|gh[pous]_\w{20,}|github_pat_|PRIVATE KEY/i;
    expect(code.filter((f) => PRIVATE.test(read(f)))).toEqual([]);
  });
});
