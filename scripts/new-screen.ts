import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Connect, Plugin } from 'vite';

/** The folder of the new screen: public/novyy-boy/, a ready site of its own beside the old one (docs/tasks/novyy-boy.md). */
export const NEW_SCREEN = 'novyy-boy';

/**
 * `npm run dev` and `vite preview` open novyy-boy/ as GitHub Pages does: its own page, and the address without the
 * slash leads to the one with it. Without this Vite answers with the old menu. The build does not change.
 */
export function newScreen(): Plugin {
  const open = (base: string, dir: string): Connect.NextHandleFunction => (req, res, next) => {
    const [path, query] = (req.url ?? '').split(/\?(.*)/s, 2);
    const search = query === undefined ? '' : `?${query}`;
    const page = `${base}${NEW_SCREEN}`;
    if ((path !== page && path !== `${page}/`) || !existsSync(join(dir, NEW_SCREEN, 'index.html'))) return next();
    if (path === page) return void res.writeHead(302, { location: `${page}/${search}` }).end();
    req.url = `${page}/index.html${search}`;
    next();
  };
  return {
    name: 'new-screen',
    configureServer: (server) => void server.middlewares.use(open(server.config.base, server.config.publicDir)),
    configurePreviewServer: (server) => void server.middlewares.use(open(server.config.base, server.config.build.outDir)),
  };
}
