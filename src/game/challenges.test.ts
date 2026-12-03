import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cellIndex, fire, randomFleetFor, shipCells } from './classic.ts';
import type { Match, Ship } from './classic.ts';
import {
  CHALLENGES, findChallenge, fireChallenge, normalizeChallengeProgress, startChallengeBattle,
} from './challenges.ts';

const challenge = CHALLENGES[0]!;

function start() {
  return startChallengeBattle(challenge, randomFleetFor(challenge.fleet, () => 0.4, challenge.size));
}

function water(ships: Ship[]) {
  const size = challenge.size;
  const occupied = new Set(ships.flatMap(shipCells).map(cell => cellIndex(cell, size)));
  return Array.from({ length: size ** 2 }, (_, index) => ({ row: Math.floor(index / size), col: index % size }))
    .filter(cell => !occupied.has(cellIndex(cell, size)));
}

function missRounds(count: number): Match {
  let match = start();
  const targets = water(match.enemy.ships);
  const replies = water(match.player.ships);
  for (let index = 0; index < count; index++) {
    match = fireChallenge(challenge, match, 'player', targets[index]!);
    match = fireChallenge(challenge, match, 'enemy', replies[index]!);
  }
  return match;
}

test('the harbor challenge starts a legal compact board with its advertised fleet and budget', () => {
  assert.equal(findChallenge('nine-shots'), challenge);
  assert.equal(findChallenge('unknown'), undefined);
  assert.equal(challenge.title, 'Девять выстрелов');
  assert.equal(challenge.size, 5);
  assert.equal(challenge.difficulty, 'relaxed');
  assert.equal(challenge.shotLimit, 9);
  assert.equal(challenge.bonus, 80);
  assert.deepEqual(challenge.fleet, [2, 1, 1]);
  const match = start();
  assert.equal(match.size, 5);
  assert.deepEqual(match.enemy.ships, challenge.enemy);
  assert.notEqual(match.enemy.ships, challenge.enemy);
  assert.throws(() => startChallengeBattle(challenge, []), RangeError);
});

test('rejected shots leave the eight-shot position unchanged and the bot still uses normal fire', () => {
  const match = missRounds(8);
  assert.equal(match.enemy.shots.length, 8);
  assert.equal(match.winner, null);
  assert.equal(fireChallenge(challenge, match, 'player', match.enemy.shots[0]!.cell), match);
  assert.equal(fireChallenge(challenge, match, 'player', { row: 5, col: 0 }), match);
  assert.equal(fireChallenge(challenge, match, 'enemy', { row: 0, col: 0 }), match);

  const miss = fireChallenge(challenge, start(), 'player', water(challenge.enemy)[0]!);
  const botTarget = miss.player.ships[0]!.start;
  assert.deepEqual(fireChallenge(challenge, miss, 'enemy', botTarget), fire(miss, 'enemy', botTarget));
});

test('the accepted ninth shot exhausts the budget even when it hits without winning', () => {
  const match = missRounds(8);
  const hit = challenge.enemy.find(ship => ship.length === 2)!.start;
  const lost = fireChallenge(challenge, match, 'player', hit);
  assert.equal(lost.enemy.shots.length, 9);
  assert.equal(lost.enemy.shots.at(-1)!.result, 'hit');
  assert.equal(lost.winner, 'enemy');
  assert.equal(fireChallenge(challenge, lost, 'player', water(challenge.enemy)[9]!), lost);

  const missed = fireChallenge(challenge, match, 'player', water(challenge.enemy)[8]!);
  assert.equal(missed.enemy.shots.at(-1)!.result, 'miss');
  assert.equal(missed.winner, 'enemy');
});

test('sinking the final ship on the ninth shot preserves the victory', () => {
  let match = missRounds(5);
  for (const target of challenge.enemy.flatMap(shipCells)) {
    match = fireChallenge(challenge, match, 'player', target);
  }
  assert.equal(match.enemy.shots.length, 9);
  assert.equal(match.winner, 'player');
});

test('saved scores retain only known challenges and feasible whole shot counts', () => {
  assert.deepEqual(normalizeChallengeProgress(undefined), {});
  assert.deepEqual(normalizeChallengeProgress([]), {});
  assert.deepEqual(normalizeChallengeProgress({ 'nine-shots': 4, unknown: 5 }), { 'nine-shots': 4 });
  assert.deepEqual(normalizeChallengeProgress({ 'nine-shots': 9 }), { 'nine-shots': 9 });
  for (const score of [3, 10, 5.5, NaN, Infinity, '5']) {
    assert.deepEqual(normalizeChallengeProgress({ 'nine-shots': score }), {});
  }
});
