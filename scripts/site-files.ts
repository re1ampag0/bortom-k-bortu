import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';
import { NEW_SCREEN } from './new-screen';

/** Not needed by the table: the tools of the author, the older copies of the fonts, what a browser asks for itself. */
const SKIP = /\.(?:br|gz|woff|map|md|html|webmanifest)$|(?:^|\/)(?:sw\.js|files\.json)$|(?:^|\/)(?:Admin|SeaMap|MapEditor|sim\.worker|seaSim\.worker)[^/]*$/;

/** Nor the new screen beside the site: it is some 85 MB, and «Витрина» shows the old one. */
export const siteFile = (name: string): boolean => !SKIP.test(name) && !name.startsWith(`${NEW_SCREEN}/`);

function walk(dir: string, root = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path, root) : [relative(root, path).split(sep).join('/')];
  });
}

/** Writes files.json beside the site: what «Витрина для экзамена» keeps on the device (src/net/offline.ts). */
export function siteFiles(): Plugin {
  let publicDir = '';
  return {
    name: 'site-files',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const files = [...Object.keys(bundle), ...(publicDir ? walk(publicDir) : [])].filter(siteFile).sort();
        this.emitFile({ type: 'asset', fileName: 'files.json', source: JSON.stringify(files) });
      },
    },
  };
}
