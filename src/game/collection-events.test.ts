import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFleetMatch, fire, randomFleetFor, shipCells } from './classic.ts';
import { COLLECTION_EVENTS, findCollectionEvent, normalizeEventProgress, startCollectionEvent } from './collection-events.ts';

const festival = findCollectionEvent('lantern-festival')!;

test('the festival uses a legal small board, fixed opponent and player opening', () => {
  assert.equal(COLLECTION_EVENTS[0], festival);
  assert.equal(findCollectionEvent('unknown'), undefined);
  assert.equal(festival.title, 'Праздник фонарей');
  assert.equal(festival.opponent, 'Капитан Лея');
  assert.equal(festival.reward, 'lantern-skiff');
  const placement = randomFleetFor(festival.fleet, () => 0.5, festival.size);
  const match = startCollectionEvent(festival, placement);
  assert.equal(match.size, 6);
  assert.deepEqual(festival.fleet, [3, 2, 1]);
  assert.deepEqual(match.player.ships, placement);
  assert.deepEqual(match.enemy.ships, festival.enemy);
  assert.notEqual(match.enemy.ships, festival.enemy);
  assert.equal(match.turn, 'player');
  assert.equal(match.turnRule, 'alternate');
  assert.throws(() => startCollectionEvent(festival, []), RangeError);
});

test('festival hits and nonterminal sinks alternate between both captains', () => {
  let match = startCollectionEvent(festival, festival.enemy);
  const [first, second] = shipCells(festival.enemy[0]);
  match = fire(match, 'player', first);
  assert.equal(match.enemy.shots.at(-1)?.result, 'hit');
  assert.equal(match.turn, 'enemy');
  assert.equal(fire(match, 'player', second), match);
  match = fire(match, 'enemy', first);
  assert.equal(match.player.shots.at(-1)?.result, 'hit');
  assert.equal(match.turn, 'player');
  assert.equal(fire(match, 'player', first), match);
  const singleton = festival.enemy[2].start;
  match = fire(match, 'player', singleton);
  assert.equal(match.enemy.shots.at(-1)?.result, 'sunk');
  assert.equal(match.turn, 'enemy');
  match = fire(match, 'enemy', singleton);
  assert.equal(match.player.shots.at(-1)?.result, 'sunk');
  assert.equal(match.turn, 'player');
  assert.equal(match.winner, null);
});

test('sinking the last festival ship still ends the match immediately', () => {
  let match = startCollectionEvent(festival, festival.enemy);
  const targets = festival.enemy.flatMap(shipCells);
  for (const [index, target] of targets.entries()) {
    match = fire(match, 'player', target);
    if (index < targets.length - 1) {
      assert.equal(match.winner, null);
      assert.equal(match.turn, 'enemy');
      match = fire(match, 'enemy', { row: 5, col: index });
      assert.equal(match.turn, 'player');
    }
  }
  assert.equal(match.winner, 'player');
  assert.equal(match.turn, 'player');
  assert.equal(fire(match, 'enemy', festival.enemy[0].start), match);
});

test('ordinary matches keep the turn on a hit or sink', () => {
  const { enemy, fleet, size } = festival;
  const match = createFleetMatch(enemy, fleet, enemy, fleet, size);
  const hit = fire(match, 'player', enemy[0].start);
  assert.equal(hit.enemy.shots.at(-1)?.result, 'hit');
  assert.equal(hit.turn, 'player');
  const sink = fire(hit, 'player', enemy[2].start);
  assert.equal(sink.enemy.shots.at(-1)?.result, 'sunk');
  assert.equal(sink.turn, 'player');
  assert.equal(fire(sink, 'player', { row: 5, col: 0 }).turn, 'enemy');
});

test('event progress keeps known completions once and drops malformed values', () => {
  assert.deepEqual(normalizeEventProgress(undefined), []);
  assert.deepEqual(normalizeEventProgress({ completed: ['lantern-festival'] }), []);
  assert.deepEqual(normalizeEventProgress(['lantern-festival', 'unknown', null, 'lantern-festival']), ['lantern-festival']);
});
