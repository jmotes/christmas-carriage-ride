import { createWriteStream } from 'node:fs';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

/**
 * Lets the pages in `tools/` list the raw downloads and save what they make: into `public/assets` for the ride, or
 * into `assets-raw` for another tool to work on.
 * Only the dev server uses this. Nothing here ends up in a build.
 */
export function assetTools() {
  return {
    name: 'asset-tools',
    apply: 'serve',
    configureServer(server) {
      const { root } = server.config;
      server.middlewares.use('/__save', saveInto(path.join(root, 'public/assets')));
      server.middlewares.use('/__save-raw', saveInto(path.join(root, 'assets-raw')));
      server.middlewares.use('/__list', listInside(path.join(root, 'assets-raw')));
    },
  };
}

/**
 * Returns the absolute path for a request, or null when it points outside the folder.
 */
function resolveInside(folder, url) {
  const relativePath = decodeURIComponent(url.split('?')[0]);
  const target = path.join(folder, relativePath);
  return target.startsWith(folder + path.sep) ? target : null;
}

function saveInto(folder) {
  return async (request, response) => {
    const target = resolveInside(folder, request.url);
    const fromOwnPage = request.headers.origin === `http://${request.headers.host}`;
    if (request.method !== 'PUT' || !target || !fromOwnPage) {
      response.statusCode = 403;
      response.end();
      return;
    }
    await mkdir(path.dirname(target), { recursive: true });
    await pipeline(request, createWriteStream(target));
    response.statusCode = 204;
    response.end();
  };
}

function listInside(folder) {
  return async (request, response) => {
    const target = resolveInside(folder, request.url);
    const names = target ? await readdir(target).catch(() => []) : [];
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify(names));
  };
}
