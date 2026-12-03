import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ABILITIES, DEFAULT_LOADOUT, chooseOpponentLoadout, fleetLengths, normalizeLoadout, validateLoadout,
  type FleetLoadout,
} from './loadout.ts';
import type { ShipModel } from '../render/catalog.ts';

const starters: ShipModel[] = ['rowboat', 'schooner', 'galleon'];

function loadout(ships: ShipModel[], equipment: FleetLoadout['equipment'] = 'none'): FleetLoadout {
  return { ships, equipment };
}

test('fleet lengths follow ship order and the starter roster is valid', () => {
  assert.deepEqual(DEFAULT_LOADOUT, loadout(starters));
  assert.deepEqual(fleetLengths(loadout(['galleon', 'rowboat', 'schooner'])), [4, 1, 2]);
  assert.equal(validateLoadout(DEFAULT_LOADOUT), true);
});

test('fleet selection enforces exact count, unique known ships and an inclusive deck limit', () => {
  assert.equal(validateLoadout(loadout(['rowboat', 'launch', 'galleon'])), true);
  assert.equal(validateLoadout(loadout(['rowboat', 'frigate', 'galleon'])), true);
  assert.equal(validateLoadout(loadout(['rowboat', 'schooner'])), false);
  assert.equal(validateLoadout(loadout(['rowboat', 'launch', 'frigate', 'schooner'])), false);
  assert.equal(validateLoadout(loadout(['rowboat', 'galleon', 'galleon'])), false);
  assert.equal(validateLoadout(loadout(['launch', 'schooner', 'brig'])), false);
  assert.equal(validateLoadout(loadout(['schooner', 'frigate', 'galleon'])), false);
  assert.equal(validateLoadout({ ships: ['rowboat', 'galleon', 'ghost'], equipment: 'none' }), false);
  assert.equal(validateLoadout({ ships: starters, equipment: 'torpedo' }), false);
  assert.equal(validateLoadout({ ships: Array(3), equipment: 'none' }), false);
  assert.equal(validateLoadout(null), false);
});

test('equipment requires a compatible ship and preserves otherwise valid fleets', () => {
  assert.equal(validateLoadout(loadout(starters, 'compass')), true);
  assert.equal(validateLoadout(loadout(starters, 'powder')), true);
  assert.equal(validateLoadout(loadout(['launch', 'brig', 'moonrunner'], 'compass')), false);
  assert.equal(validateLoadout(loadout(['rowboat', 'schooner', 'frigate'], 'powder')), false);
});

test('old, malformed and unowned saved fleets fall back to an owned starter roster', () => {
  const saved = loadout(['galleon', 'rowboat', 'schooner'], 'powder');
  assert.deepEqual(normalizeLoadout(undefined, starters), loadout(starters));
  assert.deepEqual(normalizeLoadout(loadout(['galleon', 'launch', 'schooner']), starters), loadout(starters));
  assert.deepEqual(normalizeLoadout(saved, starters), saved);
  const restored = normalizeLoadout(saved, starters);
  restored.ships[0] = 'brig';
  assert.equal(saved.ships[0], 'galleon');
});

test('matching creates several different valid bot fleets with the same total decks', () => {
  const opponents = [
    loadout(['rowboat', 'launch', 'galleon']),
    DEFAULT_LOADOUT,
    loadout(['rowboat', 'frigate', 'galleon'], 'powder'),
  ];
  for (const player of opponents) {
    const total = fleetLengths(player).reduce((sum, length) => sum + length, 0);
    const matches = new Set<string>();
    for (let step = 0; step < 20; step++) {
      const opponent = chooseOpponentLoadout(player, () => step / 20);
      assert.equal(validateLoadout(opponent), true);
      assert.equal(fleetLengths(opponent).reduce((sum, length) => sum + length, 0), total);
      assert.notDeepEqual([...opponent.ships].sort(), [...player.ships].sort());
      if (player.equipment === 'none') assert.equal(opponent.equipment, 'none');
      matches.add(opponent.ships.join(','));
    }
    assert.ok(matches.size >= 3);
  }
});

test('the regatta reward can use smoke in an owned fleet and stays out of bot draws', () => {
  const racer = loadout(['rowboat', 'free-breeze', 'galleon'], 'compass');
  assert.equal(validateLoadout(racer), true);
  assert.deepEqual(fleetLengths(racer), [1, 2, 4]);
  assert.equal(ABILITIES['free-breeze'], 'smoke');
  assert.deepEqual(normalizeLoadout(racer, starters), DEFAULT_LOADOUT);
  assert.deepEqual(normalizeLoadout(racer, [...starters, 'free-breeze']), racer);
  for (let step = 0; step < 60; step++) {
    assert.ok(!chooseOpponentLoadout(DEFAULT_LOADOUT, () => step / 60).ships.includes('free-breeze'));
  }
});
