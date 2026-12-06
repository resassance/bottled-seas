import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import { captainDatabasePath, createRoomHandler } from './src/online/http.ts';

export default defineConfig({
  server: { cors: false },
  preview: { cors: false },
  plugins: [{
    name: 'bottled-seas-rooms',
    configureServer(server) {
      const rooms = createRoomHandler({ captainDatabase: captainDatabasePath() });
      server.httpServer?.once('close', rooms.close);
      server.middlewares.use(rooms);
    },
    configurePreviewServer(server) {
      const rooms = createRoomHandler({ captainDatabase: captainDatabasePath() });
      server.httpServer.once('close', rooms.close);
      server.middlewares.use(rooms);
    },
  }, {
    name: 'bottled-seas-offline',
    apply: (_, { command, mode }) => command === 'build' && mode !== 'android',
    async writeBundle(output, bundle) {
      if (!output.dir) return;
      const directory = output.dir;
      const files = [...new Set([
        ...Object.keys(bundle), 'index.html', 'manifest.webmanifest', 'favicon.svg',
        'fonts/noto-serif-display-bold.ttf', 'icons/bottle-192.png', 'icons/bottle-512.png',
      ])].sort();
      const worker = await readFile(new URL('./src/offline-worker.js', import.meta.url), 'utf8');
      const hash = createHash('sha256').update(worker);
      for (const file of files) hash.update(file).update(await readFile(join(directory, file)));
      await writeFile(join(directory, 'sw.js'), worker
        .replace('__VERSION__', hash.digest('hex').slice(0, 16))
        .replace('__FILES__', files.join(',')));
    },
  }],
});
