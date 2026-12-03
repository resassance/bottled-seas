import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createCaptains } from './captains.ts';

const firstKey = 'a'.repeat(64);
const secondKey = 'b'.repeat(64);
const empty = { played: 0, wins: 0, losses: 0, points: 0 };

test('captain keys recover durable statistics and stay out of the database', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'bottled-captains-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const filename = join(directory, 'captains.sqlite');
  const store = createCaptains(filename);
  try {
    assert.equal(store.identify(firstKey.toUpperCase()), undefined);
    assert.throws(() => store.read('invalid-key'));
    assert.deepEqual(store.read(firstKey), empty);
    assert.deepEqual(store.read(secondKey), empty);
    const inspector = new DatabaseSync(filename, { readOnly: true });
    try {
      assert.equal(inspector.prepare('SELECT COUNT(*) AS count FROM captain_results').get()!.count, 0);
    } finally {
      inspector.close();
    }
    const first = store.identify(firstKey)!;
    const second = store.identify(secondKey)!;
    assert.equal(first, createHash('sha256').update(firstKey).digest('hex'));
    store.record('room-1:1', first, second);
    store.record('room-1:2', second, first);
  } finally {
    store.close();
  }
  assert.equal(readFileSync(filename).includes(firstKey), false);
  assert.equal(readFileSync(filename).includes(secondKey), false);

  const reopened = createCaptains(filename);
  try {
    const first = reopened.identify(firstKey)!;
    const second = reopened.identify(secondKey)!;
    reopened.record('room-1:1', first, second);
    assert.deepEqual(reopened.read(firstKey), { played: 2, wins: 1, losses: 1, points: 3 });
    assert.deepEqual(reopened.read(secondKey), { played: 2, wins: 1, losses: 1, points: 3 });
  } finally {
    reopened.close();
  }
});

test('result recording credits both captains at once and rejects mismatched retries', (t) => {
  const store = createCaptains();
  t.after(() => store.close());
  const first = store.identify(firstKey)!;
  const second = store.identify(secondKey)!;
  assert.throws(() => store.record('room-1:1', first, 'invalid-key'));
  assert.throws(() => store.record('room-1:1', first, first));
  assert.throws(() => store.record('', first, second));
  assert.deepEqual(store.read(firstKey), empty);
  assert.deepEqual(store.read(secondKey), empty);

  store.record('room-1:1', first, second);
  store.record('room-1:1', first, second);
  assert.throws(() => store.record('room-1:1', second, first));
  assert.deepEqual(store.read(firstKey), { played: 1, wins: 1, losses: 0, points: 2 });
  assert.deepEqual(store.read(secondKey), { played: 1, wins: 0, losses: 1, points: 1 });
});
