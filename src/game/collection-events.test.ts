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

test('the regatta uses a legal 7×7 board and hands over the turn on a sink or a miss', () => {
  const regatta = findCollectionEvent('white-sails');
  assert.ok(regatta);
  assert.equal(regatta.reward, 'free-breeze');
  assert.deepEqual(regatta.fleet, [3, 2, 2, 1]);
  let match = startCollectionEvent(regatta, regatta.enemy);
  assert.equal(match.size, 7);
  assert.equal(match.turn, 'player');
  assert.equal(match.turnRule, 'after-sink');

  for (const [index, target] of shipCells(regatta.enemy[0]).entries()) {
    match = fire(match, 'player', target);
    assert.equal(match.enemy.shots.at(-1)?.result, index === 2 ? 'sunk' : 'hit');
    assert.equal(match.turn, index === 2 ? 'enemy' : 'player');
  }
  const singleton = regatta.enemy[3].start;
  match = fire(match, 'enemy', singleton);
  assert.equal(match.player.shots.at(-1)?.result, 'sunk');
  assert.equal(match.turn, 'player');
  match = fire(match, 'player', { row: 6, col: 0 });
  assert.equal(match.enemy.shots.at(-1)?.result, 'miss');
  assert.equal(match.turn, 'enemy');
  match = fire(match, 'enemy', regatta.enemy[0].start);
  assert.equal(match.player.shots.at(-1)?.result, 'hit');
  assert.equal(match.turn, 'enemy');
});

test('the steam parade opens with the tactical captain on an 8×8 board', () => {
  const parade = findCollectionEvent('steam-parade');
  assert.ok(parade);
  assert.equal(parade.reward, 'lagoon-waltz');
  assert.equal(parade.difficulty, 'tactical');
  assert.equal(parade.turnRule, 'after-sink');
  let match = startCollectionEvent(parade, parade.enemy);
  assert.equal(match.size, 8);
  assert.equal(match.turn, 'enemy');
  const single = parade.enemy.find(ship => ship.length === 1)!;
  match = fire(match, 'enemy', single.start);
  assert.equal(match.player.shots.at(-1)?.result, 'sunk');
  assert.equal(match.turn, 'player');
  assert.equal(match.winner, null);
});

test('the regatta ends as soon as either captain sinks the last ship', () => {
  const regatta = findCollectionEvent('white-sails')!;
  for (const captain of ['player', 'enemy'] as const) {
    const other = captain === 'player' ? 'enemy' : 'player';
    let match = { ...startCollectionEvent(regatta, regatta.enemy), turn: captain };
    for (const [index, ship] of regatta.enemy.entries()) {
      for (const target of shipCells(ship)) match = fire(match, captain, target);
      if (index === regatta.enemy.length - 1) break;
      assert.equal(match.winner, null);
      assert.equal(match.turn, other);
      match = fire(match, other, { row: 6, col: index });
    }
    assert.equal(match.winner, captain);
    assert.equal(match.turn, captain);
    assert.equal(fire(match, other, { row: 0, col: 0 }), match);
  }
});

test('event progress keeps known completions once and drops malformed values', () => {
  assert.deepEqual(normalizeEventProgress(undefined), []);
  assert.deepEqual(normalizeEventProgress({ completed: ['lantern-festival'] }), []);
  assert.deepEqual(normalizeEventProgress(['lantern-festival', 'unknown', null, 'lantern-festival']), ['lantern-festival']);
  assert.deepEqual(normalizeEventProgress(['white-sails', 'lantern-festival', 'white-sails']), ['lantern-festival', 'white-sails']);
});
