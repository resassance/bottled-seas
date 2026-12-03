import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { captainDatabasePath, createRoomHandler } from './http.ts';

const directory = fileURLToPath(new URL('../../dist/', import.meta.url));
const index = await readFile(resolve(directory, 'index.html')).catch(() => {
  console.error('Сначала выполните npm run build.');
  process.exit(1);
});
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
const rooms = createRoomHandler({ publicOrigin: process.env.ROOM_PUBLIC_ORIGIN, captainDatabase: captainDatabasePath() });

const server = createServer((request, response) => {
  rooms(request, response, () => { void staticFile(); });

  async function staticFile() {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    const path = resolve(directory, '.' + (pathname === '/' ? '/index.html' : pathname));
    const type = types[extname(path)];
    if (!type || !path.startsWith(resolve(directory) + sep)) {
      response.writeHead(404).end();
      return;
    }
    const content = path === resolve(directory, 'index.html') ? index : await readFile(path).catch(() => null);
    if (!content) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': type,
      'Content-Length': content.length,
      'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    }).end(request.method === 'HEAD' ? undefined : content);
  }
});

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 4173);
server.once('close', rooms.close);
server.listen(port, host, () => console.log(`Bottled Seas · ${host}:${port}`));
