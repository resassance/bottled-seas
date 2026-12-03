import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createCrew } from './crew.ts';
import { RoomError } from './rooms.ts';

const first = 'a'.repeat(64);
const second = 'b'.repeat(64);
const third = 'c'.repeat(64);

test('captains are visible to each other as friends only after the recipient accepts', (t) => {
  const database = new DatabaseSync(':memory:');
  t.after(() => database.close());
  const crew = createCrew(database);
  assert.throws(() => crew.read(first), { name: 'RoomError', code: 'not_found' });
  for (const id of [first, second, third]) crew.open(id);
  const host = crew.read(first).self;
  const peer = crew.read(second).self;
  assert.match(host.code, /^[A-F0-9]{12}$/);
  assert.equal(host.name, 'Капитан ' + host.code.slice(-4));
  assert.notEqual(host.code, peer.code);
  assert.throws(() => crew.request(first, host.code), { name: 'RoomError', code: 'bad_request' });

  crew.request(first, ' ' + peer.code.toLowerCase() + ' ');
  crew.request(first, peer.code);
  assert.deepEqual(crew.read(first).outgoing, [peer]);
  assert.deepEqual(crew.read(second).incoming, [host]);
  assert.deepEqual(crew.read(third).incoming, []);
  assert.equal(crew.friends(first, second), false);
  assert.throws(() => crew.request(second, host.code), { name: 'RoomError', code: 'conflict' });
  assert.throws(() => crew.accept(first, peer.code), RoomError);
  assert.throws(() => crew.accept(third, host.code), RoomError);

  crew.accept(second, host.code);
  crew.accept(second, host.code);
  assert.deepEqual(crew.read(first).friends, [peer]);
  assert.deepEqual(crew.read(second).friends, [host]);
  assert.equal(crew.friends(second, first), true);
  assert.deepEqual(crew.read(first).outgoing, []);
  assert.deepEqual(crew.read(second).incoming, []);
  assert.deepEqual(crew.profile(first), host);

  crew.remove(third, host.code);
  assert.equal(crew.friends(second, first), true);
  crew.remove(first, peer.code);
  crew.remove(first, peer.code);
  assert.deepEqual(crew.read(second).friends, []);
  assert.equal(crew.friends(second, first), false);
  crew.request(second, host.code);
  crew.remove(first, peer.code);
  assert.deepEqual(crew.read(second).outgoing, []);
});

test('social codes, aliases and friendship persist with the same database', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'bottled-crew-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const filename = join(directory, 'captains.sqlite');
  let firstCode: string;
  let secondCode: string;
  {
    const database = new DatabaseSync(filename);
    try {
      const crew = createCrew(database);
      crew.open(first);
      crew.open(second);
      firstCode = crew.read(first).self.code;
      secondCode = crew.read(second).self.code;
      crew.name(first, '  Рифовый капитан  ');
      for (const invalid of ['', 'a'.repeat(25), 'Имя\nкапитана', 'слово\u202E']) {
        assert.throws(() => crew.name(first, invalid), { name: 'RoomError', code: 'bad_request' });
      }
      crew.request(second, firstCode);
      crew.accept(first, secondCode);
    } finally {
      database.close();
    }
  }
  const database = new DatabaseSync(filename);
  t.after(() => database.close());
  const crew = createCrew(database);
  crew.open(first);
  crew.open(second);
  assert.deepEqual(crew.read(second).friends, [{ code: firstCode, name: 'Рифовый капитан' }]);
  assert.equal(crew.read(second).self.code, secondCode);
  assert.equal(crew.lookup(firstCode)?.id, first);
  assert.deepEqual(crew.profile(first), { code: firstCode, name: 'Рифовый капитан' });
});

test('relation capacity bounds pending requests and is released by removal', (t) => {
  const database = new DatabaseSync(':memory:');
  t.after(() => database.close());
  const crew = createCrew(database);
  crew.open(first);
  const code = crew.read(first).self.code;
  const peers = Array.from({ length: 65 }, (_, index) => index.toString(16).padStart(64, '0'));
  for (const peer of peers) crew.open(peer);
  for (const peer of peers.slice(0, -1)) crew.request(peer, code);
  assert.throws(() => crew.request(peers[64]!, code), { name: 'RoomError', code: 'capacity' });
  crew.remove(first, crew.read(peers[0]!).self.code);
  crew.request(peers[64]!, code);
  assert.equal(crew.read(first).incoming.length, 64);
});
