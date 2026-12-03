import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { SHIP_CATALOG } from '../render/catalog.ts';
import { createCrew } from './crew.ts';
import type { CrewShowcase } from './protocol.ts';
import { createShowcases } from './showcases.ts';

const first = 'a'.repeat(64);
const second = 'b'.repeat(64);
const sample: CrewShowcase = { favorite: 'schooner', ships: ['rowboat', 'schooner'], biome: 'reef' };

test('showcases are opt-in, isolated by captain and independently updatable', (t) => {
  const database = new DatabaseSync(':memory:');
  t.after(() => database.close());
  const crew = createCrew(database);
  const showcases = createShowcases(database);
  crew.open(first);
  crew.open(second);
  assert.equal(showcases.read(first), null);
  assert.deepEqual(showcases.save(first, sample), sample);
  assert.equal(showcases.read(second), null);
  const secondShowcase = { ...sample, favorite: 'rowboat', biome: 'polar' } as const;
  assert.deepEqual(showcases.save(second, secondShowcase), secondShowcase);
  showcases.hide(first);
  showcases.hide(first);
  assert.equal(showcases.read(first), null);
  assert.deepEqual(showcases.read(second), secondShowcase);
});

test('showcase validation rejects malformed snapshots without altering the saved exhibit', (t) => {
  const database = new DatabaseSync(':memory:');
  t.after(() => database.close());
  const crew = createCrew(database);
  const showcases = createShowcases(database);
  crew.open(first);
  showcases.save(first, sample);

  const invalid = [
    null, [], {}, { ...sample, stats: { wins: 30 } }, { ...sample, biome: 'desert' },
    { ...sample, favorite: 'frigate' }, { ...sample, ships: 'schooner' }, { ...sample, ships: [] },
    { ...sample, ships: ['rowboat', 'schooner', 'schooner'] }, { ...sample, ships: ['schooner', 'unknown'] },
    { ...sample, ships: Array.from({ length: SHIP_CATALOG.length + 1 }, () => 'schooner') },
  ];
  for (const snapshot of invalid) {
    assert.throws(() => showcases.save(first, snapshot), { name: 'RoomError', code: 'bad_request' });
  }
  assert.deepEqual(showcases.read(first), sample);
});

test('the most recent showcase persists after closing the database', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'bottled-showcases-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const filename = join(directory, 'captains.sqlite');
  const updated = { ...sample, favorite: 'rowboat', biome: 'cove' } as const;
  const original = new DatabaseSync(filename);
  try {
    createCrew(original).open(first);
    const showcases = createShowcases(original);
    showcases.save(first, sample);
    showcases.save(first, updated);
  } finally {
    original.close();
  }
  const reopened = new DatabaseSync(filename);
  t.after(() => reopened.close());
  assert.deepEqual(createShowcases(reopened).read(first), updated);
});
