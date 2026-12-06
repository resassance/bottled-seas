import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ShipAssets } from './assets.ts';
import { SHIP_CATALOG } from './catalog.ts';
import { ABILITIES, chooseOpponentLoadout, DEFAULT_LOADOUT, fleetLengths, validateLoadout } from '../game/loadout.ts';

test('battle models reuse a lower-resolution mesh while keeping each ship silhouette', () => {
  const assets = new ShipAssets();
  try {
    for (const { id } of SHIP_CATALOG) {
      const exhibit = assets.createShip(id).geometry;
      const board = assets.createShip(id, 'board').geometry;
      assert.equal(assets.createShip(id, 'board').geometry, board);
      assert.ok(board.index!.count < exhibit.index!.count * 0.65, id);
      assert.ok(Math.abs(board.boundingBox!.max.x - exhibit.boundingBox!.max.x) <= 0.05, id);
      assert.ok(Math.abs(board.boundingBox!.max.y - exhibit.boundingBox!.max.y) <= 0.05, id);
    }
  } finally {
    assets.dispose();
  }
});

test('the bottle ships retain their distinct hull profiles in both views', () => {
  const reef = SHIP_CATALOG.find(({ id }) => id === 'reef-skipper');
  const aurora = SHIP_CATALOG.find(({ id }) => id === 'aurora-cutter');
  assert.ok(reef);
  assert.ok(aurora);
  assert.equal(reef.rarity, 'Редкий');
  assert.equal(aurora.rarity, 'Легендарный');

  const assets = new ShipAssets();
  try {
    for (const detail of ['full', 'board'] as const) {
      const reefHull = assets.createShip(reef.id, detail).geometry.boundingBox!;
      const cutter = assets.createShip(aurora.id, detail).geometry.boundingBox!;
      assert.ok(reefHull.max.z + reefHull.min.z > 0.17);
      assert.ok(cutter.max.y - reefHull.max.y > 0.16);
      assert.ok(cutter.min.y < reefHull.min.y);
    }
  } finally {
    assets.dispose();
  }
});

test('bottle ships can be equipped, with regular bot rosters still available', () => {
  const loadout = { ships: ['rowboat', 'reef-skipper', 'aurora-cutter'], equipment: 'compass' } as const;
  const player = { ...loadout, ships: [...loadout.ships] };
  assert.equal(validateLoadout(player), true);
  assert.deepEqual(fleetLengths(player), [1, 2, 4]);
  assert.equal(ABILITIES['reef-skipper'], 'flare');
  assert.equal(ABILITIES['aurora-cutter'], 'smoke');
  const junk = SHIP_CATALOG.find(({ id }) => id === 'tea-junk');
  assert.ok(junk);
  assert.equal(junk.rarity, 'Редкий');
  assert.equal(ABILITIES[junk.id], 'sonar');
  assert.ok(validateLoadout({ ships: ['rowboat', junk.id, 'galleon'], equipment: 'compass' }));
  for (let index = 0; index < 60; index++) {
    const bot = chooseOpponentLoadout(DEFAULT_LOADOUT, () => index / 60);
    assert.ok(!bot.ships.includes('reef-skipper'));
    assert.ok(!bot.ships.includes('aurora-cutter'));
    assert.ok(!bot.ships.includes(junk.id));
  }
});

test('the event skiff can equip signal rockets and remains outside the regular bot fleet', () => {
  const skiff = SHIP_CATALOG.find(({ id }) => id === 'lantern-skiff');
  assert.ok(skiff);
  assert.equal(skiff.rarity, 'Редкий');
  assert.equal(skiff.length, 2);
  assert.equal(ABILITIES[skiff.id], 'flare');
  assert.ok(validateLoadout({ ships: ['rowboat', skiff.id, 'galleon'], equipment: 'compass' }));
  for (let index = 0; index < 60; index++) {
    assert.ok(!chooseOpponentLoadout(DEFAULT_LOADOUT, () => index / 60).ships.includes(skiff.id));
  }
});

test('the regatta sloop preserves its slender hull and tall sail in both views', () => {
  const prize = SHIP_CATALOG.find(({ id }) => id === 'free-breeze');
  assert.ok(prize);
  assert.equal(prize.rarity, 'Редкий');
  const assets = new ShipAssets();
  try {
    for (const detail of ['full', 'board'] as const) {
      const racer = assets.createShip(prize.id, detail).geometry.boundingBox!;
      const schooner = assets.createShip('schooner', detail).geometry.boundingBox!;
      const skiff = assets.createShip('lantern-skiff', detail).geometry.boundingBox!;
      assert.ok(racer.max.y > skiff.max.y + .05);
      assert.ok(racer.max.x - racer.min.x > schooner.max.x - schooner.min.x);
      assert.ok(racer.max.z - racer.min.z < schooner.max.z - schooner.min.z);
    }
  } finally {
    assets.dispose();
  }
});

test('the steam parade prize keeps a wide, low silhouette and stays out of regular bot draws', () => {
  const prize = SHIP_CATALOG.find(({ id }) => id === 'lagoon-waltz');
  assert.ok(prize);
  assert.equal(prize.length, 2);
  assert.equal(ABILITIES[prize.id], 'sonar');
  assert.ok(validateLoadout({ ships: ['rowboat', prize.id, 'galleon'], equipment: 'compass' }));
  const assets = new ShipAssets();
  try {
    for (const detail of ['full', 'board'] as const) {
      const paddler = assets.createShip(prize.id, detail).geometry.boundingBox!;
      const launch = assets.createShip('launch', detail).geometry.boundingBox!;
      const sloop = assets.createShip('free-breeze', detail).geometry.boundingBox!;
      assert.ok(paddler.max.z - paddler.min.z > launch.max.z - launch.min.z + .12);
      assert.ok(paddler.max.y < sloop.max.y);
    }
    for (let index = 0; index < 60; index++) {
      assert.ok(!chooseOpponentLoadout(DEFAULT_LOADOUT, () => index / 60).ships.includes(prize.id));
    }
  } finally {
    assets.dispose();
  }
});
