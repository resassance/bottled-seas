import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD_SIZE, randomFleetFor } from './classic.ts';
import { applyExpandedAction, expandedBotAction } from './expanded.ts';
import { DEFAULT_LOADOUT, deckCount, fleetLengths, validateLoadout } from './loadout.ts';
import { RIVALS, findRival, normalizeRivalProgress, startRivalBattle } from './rivals.ts';

const placement = randomFleetFor(fleetLengths(DEFAULT_LOADOUT), () => 0.4);

test('captains bring distinct legal fixed fleets against the same seven-deck loan', () => {
  assert.deepEqual(RIVALS.map(({ id }) => id), ['blue-fog', 'triple-salvo']);
  assert.equal(findRival('unknown'), undefined);
  assert.notDeepEqual(RIVALS[0]!.enemy, RIVALS[1]!.enemy);
  for (const rival of RIVALS) {
    assert.equal(findRival(rival.id), rival);
    assert.equal(rival.size, BOARD_SIZE);
    assert.equal(rival.bonus, 100);
    assert.equal(validateLoadout(rival.loadout), true);
    assert.equal(deckCount(rival.loadout), 7);
    const duel = startRivalBattle(rival, placement);
    assert.equal(duel.match.turn, rival.first);
    assert.deepEqual(duel.loadouts.player, DEFAULT_LOADOUT);
    assert.notEqual(duel.loadouts.player.ships, DEFAULT_LOADOUT.ships);
    assert.deepEqual(duel.loadouts.enemy, rival.loadout);
    assert.deepEqual(duel.match.enemy.ships, rival.enemy);
    assert.notEqual(duel.match.enemy.ships, rival.enemy);
    assert.throws(() => startRivalBattle(rival, []), RangeError);
  }
});

test('Astra opens with smoke and Remi uses an enhanced barrage after the player misses', () => {
  const fog = findRival('blue-fog')!;
  const astra = startRivalBattle(fog, placement);
  assert.equal(astra.match.turn, 'enemy');
  const cover = expandedBotAction(astra, fog.difficulty, () => 0.5)!;
  const covered = applyExpandedAction(astra, 'enemy', cover);
  assert.equal(covered.events.at(-1)?.kind, 'smoke');
  assert.deepEqual(covered.smoke.enemy, [0]);
  assert.equal(covered.match.turn, 'enemy');

  const salvo = findRival('triple-salvo')!;
  const remi = startRivalBattle(salvo, placement);
  assert.equal(remi.match.turn, 'player');
  const missed = applyExpandedAction(remi, 'player', { kind: 'shot', cell: { row: 0, col: 0 } });
  assert.equal(missed.match.turn, 'enemy');
  const barrage = expandedBotAction(missed, salvo.difficulty, () => 0.5)!;
  const attacked = applyExpandedAction(missed, 'enemy', barrage);
  assert.equal(attacked.events.at(-1)?.kind, 'barrage');
  assert.equal(attacked.events.at(-1)?.shots.length, 3);
});

test('rival progress retains known victories once and ignores old or malformed data', () => {
  assert.deepEqual(normalizeRivalProgress(undefined), []);
  assert.deepEqual(normalizeRivalProgress({ 'blue-fog': true }), []);
  assert.deepEqual(normalizeRivalProgress(['missing', 'triple-salvo', null, 'blue-fog', 'triple-salvo']), ['blue-fog', 'triple-salvo']);
});
