import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botTarget, fire, randomFleetFor, shipCells } from './classic.ts';
import { EXPEDITIONS, beginExpedition, findExpedition, normalizeExpeditions, settleExpedition, startExpeditionBattle } from './expeditions.ts';

test('the shoals route has two playable boards and the tactical captain fires first', () => {
  const expedition = findExpedition('shoals')!;
  assert.equal(EXPEDITIONS[0], expedition);
  assert.equal(expedition.bonus, 100);
  assert.equal(findExpedition('unknown'), undefined);
  assert.deepEqual(expedition.legs.map(({ id, size, fleet, difficulty }) => ({ id, size, fleet, difficulty })), [
    { id: 'sandbar', size: 5, fleet: [2, 1, 1], difficulty: 'relaxed' },
    { id: 'last-light', size: 6, fleet: [3, 2, 1], difficulty: 'tactical' },
  ]);

  for (const leg of expedition.legs) {
    const placement = randomFleetFor(leg.fleet, () => 0.5, leg.size);
    let match = startExpeditionBattle(leg, placement);
    assert.deepEqual(match.player.ships, placement);
    assert.deepEqual(match.enemy.ships, leg.enemy);
    assert.notEqual(match.enemy.ships, leg.enemy);
    assert.equal(match.size, leg.size);
    assert.equal(match.turn, leg.id === 'last-light' ? 'enemy' : 'player');
    assert.throws(() => startExpeditionBattle(leg, []), RangeError);
    assert.equal(fire(match, match.turn, { row: leg.size, col: 0 }), match);

    while (!match.winner && match.turn === 'enemy') {
      const target = botTarget(match.player, leg.difficulty, () => 0.5, leg.size)!;
      match = fire(match, 'enemy', target);
    }
    for (const cell of leg.enemy.flatMap(shipCells)) match = fire(match, 'player', cell);
    assert.equal(match.winner, 'player');
  }
});

test('the reef route has three legal boards and only the channel alternates every shot', () => {
  const route = findExpedition('reef');
  assert.ok(route);
  assert.equal(route.title, 'Коралловый фарватер');
  assert.equal(route.bonus, 150);
  assert.deepEqual(route.legs.map(({ id, size, first, turnRule }) => ({ id, size, first, turnRule })), [
    { id: 'coral-gate', size: 6, first: 'player', turnRule: undefined },
    { id: 'tidal-step', size: 7, first: 'player', turnRule: 'alternate' },
    { id: 'lagoon-watch', size: 8, first: 'enemy', turnRule: undefined },
  ]);
  for (const leg of route.legs) {
    const placement = randomFleetFor(leg.fleet, () => .5, leg.size);
    const match = startExpeditionBattle(leg, placement);
    assert.equal(match.size, leg.size);
    assert.equal(match.turn, leg.first);
    const target = (leg.first === 'player' ? leg.enemy : placement)[0]!.start;
    const hit = fire(match, leg.first, target);
    assert.notEqual(hit, match);
    assert.equal(hit.turn, leg.turnRule === 'alternate' ? 'enemy' : leg.first);
  }
});

test('the amber route has three legal boards and passes the turn after a non-final sink in the strait', () => {
  const route = findExpedition('amber');
  assert.ok(route);
  assert.equal(route.bonus, 150);
  assert.deepEqual(route.legs.map(({ id, size, first, turnRule }) => ({ id, size, first, turnRule })), [
    { id: 'palm-pier', size: 6, first: 'player', turnRule: undefined },
    { id: 'amber-strait', size: 7, first: 'player', turnRule: 'after-sink' },
    { id: 'island-post', size: 8, first: 'enemy', turnRule: undefined },
  ]);
  const setups = route.legs.map(leg => startExpeditionBattle(leg, randomFleetFor(leg.fleet, () => .5, leg.size)));
  assert.deepEqual(setups.map(({ size, turn }) => [size, turn]), [[6, 'player'], [7, 'player'], [8, 'enemy']]);
  let strait = setups[1]!;
  const [bow, midship, stern] = shipCells(strait.enemy.ships[0]!);
  strait = fire(strait, 'player', bow!);
  assert.equal(strait.turn, 'player');
  assert.equal(strait.enemy.shots.at(-1)?.result, 'hit');
  strait = fire(strait, 'player', midship!);
  assert.equal(strait.turn, 'player');
  strait = fire(strait, 'player', stern!);
  assert.equal(strait.turn, 'enemy');
  assert.equal(strait.enemy.shots.at(-1)?.result, 'sunk');
  assert.equal(strait.winner, null);
});

test('saved history accounts for completions across routes and reserves the current voyage', () => {
  assert.deepEqual(normalizeExpeditions({ serial: 3, completed: { shoals: 2, reef: 1 } }).completed, { shoals: 2, reef: 1 });
  assert.deepEqual(normalizeExpeditions({ serial: 3, active: { id: 'reef', run: 3, leg: 2, attempt: 1 },
    completed: { shoals: 1, reef: 2 } }).completed, { shoals: 1 });
});

test('departing keeps an active ticket and a successful voyage permits a distinct new run', () => {
  const initial = normalizeExpeditions(undefined);
  assert.deepEqual(initial, { serial: 0, completed: {} });
  const first = beginExpedition(initial, 'shoals');
  assert.deepEqual(first.active, { id: 'shoals', run: 1, leg: 0, attempt: 1 });
  assert.equal(beginExpedition(first, 'shoals'), first);

  const arrival = settleExpedition(first, first.active!, true)!;
  assert.equal(arrival.completed, false);
  assert.deepEqual(arrival.progress.active, { id: 'shoals', run: 1, leg: 1, attempt: 1 });
  assert.deepEqual(arrival.progress.completed, {});
  assert.deepEqual(first.active, { id: 'shoals', run: 1, leg: 0, attempt: 1 });

  const landed = settleExpedition(arrival.progress, arrival.progress.active!, true)!;
  assert.deepEqual(landed, { progress: { serial: 1, completed: { shoals: 1 } }, completed: true });
  assert.equal(settleExpedition(landed.progress, arrival.progress.active!, true), undefined);

  const second = beginExpedition(landed.progress, 'shoals');
  assert.deepEqual(second, { serial: 2, active: { id: 'shoals', run: 2, leg: 0, attempt: 1 }, completed: { shoals: 1 } });
  assert.equal(settleExpedition(second, first.active!, true), undefined);
});

test('a defeat preserves the current stop but replaces the attempt, including after reload', () => {
  const first = beginExpedition(normalizeExpeditions(null), 'shoals');
  const outbound = settleExpedition(first, first.active!, true)!.progress;
  const failed = settleExpedition(outbound, outbound.active!, false)!;
  assert.equal(failed.completed, false);
  assert.deepEqual(failed.progress.active, { id: 'shoals', run: 1, leg: 1, attempt: 2 });

  const loaded = normalizeExpeditions(JSON.parse(JSON.stringify(failed.progress)));
  assert.deepEqual(loaded, failed.progress);
  assert.equal(settleExpedition(loaded, outbound.active!, true), undefined);
  assert.equal(settleExpedition(loaded, outbound.active!, false), undefined);
  assert.equal(settleExpedition(loaded, { ...loaded.active!, leg: 0 }, true), undefined);
  assert.equal(settleExpedition(loaded, loaded.active!, true)!.completed, true);
});

test('normalization rejects unusable tickets and contradictory completion counts', () => {
  const invalidTickets = [
    null, [], { id: 'missing', run: 3, leg: 0, attempt: 1 }, { id: 'shoals', run: 2, leg: 0, attempt: 1 },
    { id: 'shoals', run: 3, leg: 2, attempt: 1 }, { id: 'shoals', run: 3, leg: 1, attempt: 0 },
    { id: 'shoals', run: 3, leg: 0.2, attempt: 1 },
  ];
  for (const active of invalidTickets) {
    assert.deepEqual(normalizeExpeditions({ serial: 3, active, completed: { shoals: 2, bogus: 4 } }), {
      serial: 3, completed: { shoals: 2 },
    });
  }
  for (const serial of [null, '2', -1, 1.2, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.deepEqual(normalizeExpeditions({ serial, completed: { shoals: 1 } }), { serial: 0, completed: {} });
  }
  assert.deepEqual(normalizeExpeditions({ serial: 3, active: { id: 'shoals', run: 3, leg: 0, attempt: 1 }, completed: { shoals: 3 } }), {
    serial: 3, active: { id: 'shoals', run: 3, leg: 0, attempt: 1 }, completed: {},
  });
  const exhausted = normalizeExpeditions({ serial: Number.MAX_SAFE_INTEGER });
  assert.equal(beginExpedition(exhausted, 'shoals'), exhausted);
});
