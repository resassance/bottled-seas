import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTTLE_GUARANTEE, BOTTLE_ODDS, BOTTLE_POOL, BOTTLE_PRICE, BOTTLE_REFUNDS, GUARANTEED_ODDS,
  creditPearls, drawBottle, normalizeEconomy, type BottleEntry, type Economy } from './economy.ts';
import type { ShipModel } from '../render/catalog.ts';

const initial: Economy = { pearls: 0, streak: 0, opened: 0, history: [] };

function draw(economy: Economy, rarity: number, member: number, owned: readonly ShipModel[] = []) {
  const samples = [rarity, member];
  const result = drawBottle(economy, owned, () => {
    const sample = samples.shift();
    assert.notEqual(sample, undefined, 'a draw needs exactly two random samples');
    return sample!;
  });
  assert.ok(result);
  assert.equal(samples.length, 0);
  return result;
}

test('the banner publishes the probability and duplicate refund table used for both draw paths', () => {
  assert.equal(BOTTLE_PRICE, 100);
  assert.equal(BOTTLE_GUARANTEE, 5);
  assert.deepEqual(Object.values(BOTTLE_ODDS), [55, 30, 12, 3]);
  assert.deepEqual(Object.values(GUARANTEED_ODDS), [0, 65, 28, 7]);
  assert.deepEqual(Object.values(BOTTLE_REFUNDS), [20, 30, 45, 65]);
  assert.deepEqual(Object.values(BOTTLE_POOL), [
    ['rowboat', 'launch', 'schooner'], ['brig', 'frigate', 'tea-junk', 'reef-skipper'],
    ['galleon', 'moonrunner'], ['sun-crown', 'aurora-cutter'],
  ]);
});

test('the ordinary draw uses the published rarity threshold and equally sized ship intervals', () => {
  const funded = { ...initial, pearls: 100 };
  const samples = [
    [0, 0, 'rowboat'], [0.2, 1 / 3, 'launch'], [0.54999, 2 / 3, 'schooner'],
    [0.55, 0, 'brig'], [0.70, 1 / 3, 'frigate'], [0.70, 0.625, 'tea-junk'], [0.84999, 0.999, 'reef-skipper'],
    [0.85, 0, 'galleon'], [0.96999, 0.5, 'moonrunner'],
    [0.97, 0, 'sun-crown'], [0.9999, 0.5, 'aurora-cutter'],
  ] as const;
  for (const [rarity, member, ship] of samples) {
    const { economy, entry } = draw(funded, rarity, member);
    assert.deepEqual(entry, { number: 1, ship, refund: 0, guaranteed: false });
    assert.equal(economy.pearls, 0);
    assert.equal(economy.opened, 1);
    assert.deepEqual(economy.history, [entry]);
  }
});

test('four common duplicates earn a fifth draw of rare or better and reset the streak', () => {
  let economy = { ...initial, pearls: 500 };
  for (let count = 1; count < 5; count++) {
    const next = draw(economy, 0, 0, ['rowboat']);
    assert.equal(next.entry.ship, 'rowboat');
    assert.equal(next.entry.guaranteed, false);
    assert.equal(next.economy.streak, count);
    economy = next.economy;
  }
  for (const [roll, ship] of [[0, 'brig'], [0.649999, 'brig'], [0.65, 'galleon'], [0.929999, 'galleon'], [0.93, 'sun-crown']] as const) {
    const result = draw(economy, roll, 0);
    assert.equal(result.entry.ship, ship);
    assert.equal(result.entry.guaranteed, true);
    assert.equal(result.economy.streak, 0);
    assert.equal(result.economy.opened, 5);
  }
});

test('an ordinary rare result resets the streak before the guarantee', () => {
  const { economy, entry } = draw({ ...initial, pearls: 100, streak: 3, opened: 3 }, 0.55, 0);
  assert.equal(economy.streak, 0);
  assert.equal(entry.guaranteed, false);
});

test('duplicate compensation and payment both apply to a fresh immutable economy', () => {
  const funded = { ...initial, pearls: 100 };
  for (const [roll, ship, refund] of [[0, 'rowboat', 20], [0.6, 'brig', 30], [0.9, 'galleon', 45], [0.99, 'sun-crown', 65]] as const) {
    const { economy, entry } = draw(funded, roll, 0, [ship]);
    assert.equal(entry.ship, ship);
    assert.equal(entry.refund, refund);
    assert.equal(economy.pearls, refund);
    assert.deepEqual(funded, { ...initial, pearls: 100 });
  }
});

test('an unaffordable bottle leaves the economy untouched without sampling randomness', () => {
  const broke = { ...initial, pearls: 99 };
  const result = drawBottle(broke, [], () => { throw new Error('unexpected RNG'); });
  assert.equal(result, undefined);
  assert.deepEqual(broke, { ...initial, pearls: 99 });
});

test('bottle history is newest first and stores the twenty most recent openings', () => {
  let economy = { ...initial, pearls: 2600 };
  for (let count = 0; count < 25; count++) economy = draw(economy, 0.65, 0).economy;
  assert.equal(economy.opened, 25);
  assert.equal(economy.history.length, 20);
  assert.deepEqual(economy.history.map(entry => entry.number), [25, 24, 23, 22, 21, 20, 19, 18, 17, 16,
    15, 14, 13, 12, 11, 10, 9, 8, 7, 6]);
});

test('save normalization filters invalid records, clamps streak, and clears corrupted balances', () => {
  assert.deepEqual(normalizeEconomy(null), initial);
  assert.deepEqual(normalizeEconomy({ pearls: '100', opened: -1, streak: Infinity, history: ['brig'] }), initial);
  const history = [
    { number: 9, ship: 'sun-crown', refund: 65, guaranteed: true },
    { number: 20, ship: 'schooner', refund: 20, guaranteed: false },
    { number: 15, ship: 'rowboat', refund: 20, guaranteed: false },
    { number: 21, ship: 'launch', refund: 0, guaranteed: false },
    { number: 15, ship: 'schooner-typo', refund: 0, guaranteed: false },
    { number: 8, ship: 'launch', refund: 45, guaranteed: false },
    { number: 6, ship: 'launch', refund: 20, guaranteed: true },
    { number: 4, ship: 'brig', refund: 0, guaranteed: 'true' },
    { number: 1, ship: 'rowboat', refund: 0, guaranteed: false },
    { number: 1, ship: 'schooner', refund: 0, guaranteed: false },
  ];
  assert.deepEqual(normalizeEconomy({ pearls: -50, opened: 20, streak: 100, history }), {
    pearls: 0, opened: 20, streak: 4, history: [history[1], history[2], history[0], history[8]],
  });
  const tooLong: BottleEntry[] = Array.from({ length: 22 }, (_, index) => ({
    number: index + 1, ship: 'brig', guaranteed: false, refund: 0,
  }));
  assert.equal(normalizeEconomy({ opened: 22, history: tooLong }).history.at(-1)?.number, 3);
});

test('pearls can only be credited in whole positive units and never overflow', () => {
  assert.equal(creditPearls(initial, 25).pearls, 25);
  for (const amount of [0, -1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(creditPearls(initial, amount), initial);
  }
  const wealthy = { ...initial, pearls: Number.MAX_SAFE_INTEGER - 4 };
  assert.equal(creditPearls(wealthy, 30).pearls, Number.MAX_SAFE_INTEGER);
  assert.equal(wealthy.pearls, Number.MAX_SAFE_INTEGER - 4);
});
