import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Connect, Plugin } from 'vite';

/** The folder of the new screen: public/novyy-boy/, a ready site of its own beside the old one (docs/tasks/novyy-boy.md). */
export const NEW_SCREEN = 'novyy-boy';

/** The page of the new screen with the address of the game server in it: on GitHub Pages there is no server of its own to ask. */
export const withServer = (html: string, url: string | undefined): string => {
  const address = url?.trim();
  if (!address) return html;
  const text = address.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return html.replace(/(<meta charset="?utf-8"?>)/i, (m) => `${m}\n<meta name="server-igry" content="${text}">`);
};

/**
 * `npm run dev` and `vite preview` open novyy-boy/ as GitHub Pages does: its own page, and the address without the
 * slash leads to the one with it, a missing file is 404. Without this Vite answers all three with the old menu.
 * The build writes VITE_SERVER_URL into the page (the old screen takes it the same way, src/net/server-url.ts).
 */
export function newScreen(): Plugin {
  const open = (base: string, dir: string): Connect.NextHandleFunction => (req, res, next) => {
    const [path, query] = (req.url ?? '').split(/\?(.*)/s, 2);
    const search = query === undefined ? '' : `?${query}`;
    const page = `${base}${NEW_SCREEN}`;
    if ((path !== page && !path.startsWith(`${page}/`)) || !existsSync(join(dir, NEW_SCREEN, 'index.html'))) return next();
    if (path === page) return void res.writeHead(302, { location: `${page}/${search}` }).end();
    if (path !== `${page}/`) return existsSync(join(dir, NEW_SCREEN, decodeURI(path.slice(page.length)))) ? next() : void res.writeHead(404).end();
    req.url = `${page}/index.html${search}`;
    next();
  };
  let page = '';
  let server: string | undefined;
  return {
    name: 'new-screen',
    configResolved: (config) => {
      page = resolve(config.root, config.build.outDir, NEW_SCREEN, 'index.html');
      server = (config.env as Record<string, string | undefined>).VITE_SERVER_URL;
    },
    closeBundle: () => {
      if (server && existsSync(page)) writeFileSync(page, withServer(readFileSync(page, 'utf8'), server));
    },
    configureServer: (server) => void server.middlewares.use(open(server.config.base, server.config.publicDir)),
    configurePreviewServer: (server) => void server.middlewares.use(open(server.config.base, resolve(server.config.root, server.config.build.outDir))),
  };
}
