import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomFleet, type Ship } from '../game/classic.ts';
import { DEFAULT_LOADOUT } from '../game/loadout.ts';
import { createMatchmaking } from './matchmaking.ts';
import type { MatchmakingPreferences, MatchmakingView } from './protocol.ts';
import { createRooms, RoomError } from './rooms.ts';

const classic = { mode: 'classic' } as const;
const expanded = (decks: number): MatchmakingPreferences => ({ mode: 'expanded', decks });
const token = (number: number) => number.toString(16).padStart(64, '0');
const waiting = { phase: 'waiting' } as const;
const cancelled = { phase: 'cancelled' } as const;

function matched(view: MatchmakingView) {
  assert.equal(view.phase, 'matched');
  return view.session;
}

function setup() {
  let time = 0;
  const now = () => time;
  const rooms = createRooms({ now });
  const matchmaking = createMatchmaking(rooms, { now });
  return { rooms, matchmaking, now, advance: (ms: number) => { time += ms; } };
}

test('queue retries give each captain their own session and current room view', () => {
  const { rooms, matchmaking } = setup();
  assert.deepEqual(matchmaking.search(token(1), classic), waiting);
  assert.deepEqual(matchmaking.search(token(1), classic), waiting);
  const second = matched(matchmaking.search(token(2), classic));
  const first = matched(matchmaking.search(token(1), classic));
  assert.equal(first.code, second.code);
  assert.notEqual(first.token, second.token);
  assert.equal(first.room.phase, 'placement');
  assert.deepEqual(first.room.matchmaking, {});
  assert.throws(() => rooms.join(first.code), { code: 'full' });
  assert.throws(() => rooms.read(first.code, token(1)), { code: 'unauthorized' });
  rooms.command(first.code, first.token, { kind: 'ready', round: 1, ships: randomFleet(() => 0) });
  const replay = matched(matchmaking.search(token(2), classic));
  assert.equal(replay.token, second.token);
  assert.equal(replay.room.peer?.ready, true);
  assert.equal(replay.room.self.ships, undefined);
  assert.deepEqual(matchmaking.search(token(3), classic), waiting);
});

test('expanded searches pair only equal deck counts and enforce that count at either seat', () => {
  const { rooms, matchmaking } = setup();
  assert.deepEqual(matchmaking.search(token(1), expanded(6)), waiting);
  assert.deepEqual(matchmaking.search(token(2), classic), waiting);
  assert.deepEqual(matchmaking.search(token(3), expanded(7)), waiting);
  const peer = matched(matchmaking.search(token(4), expanded(6)));
  const captain = matched(matchmaking.search(token(1), expanded(6)));
  assert.deepEqual(peer.room.matchmaking, { decks: 6 });
  assert.deepEqual(matchmaking.search(token(3), expanded(7)), waiting);
  assert.equal(rooms.create('expanded').room.matchmaking, undefined);

  const layout = (lengths: number[]): Ship[] => lengths.map((length, id) => ({
    id, length, start: { row: id * 2, col: 0 }, orientation: 'horizontal',
  }));
  const incorrect = { kind: 'ready', round: 1, loadout: DEFAULT_LOADOUT, ships: layout([1, 2, 4]) };
  const correct = { kind: 'ready', round: 1, loadout: { ships: ['rowboat', 'schooner', 'frigate'], equipment: 'none' }, ships: layout([1, 2, 3]) };
  for (const { code, token: credential } of [captain, peer]) {
    assert.throws(() => rooms.command(code, credential, incorrect), { code: 'deck_mismatch' });
    assert.equal(rooms.read(code, credential).self.ready, false);
  }
  assert.equal(rooms.command(captain.code, captain.token, correct).phase, 'placement');
  assert.equal(rooms.command(peer.code, peer.token, correct).phase, 'battle');
});

test('heartbeats extend a search for ten seconds and stale tickets stop pairing', () => {
  const { matchmaking, advance } = setup();
  assert.deepEqual(matchmaking.search(token(1), classic), waiting);
  advance(9_000);
  assert.deepEqual(matchmaking.search(token(1), classic), waiting);
  advance(9_000);
  const second = matched(matchmaking.search(token(2), classic));
  assert.equal(second.code, matched(matchmaking.search(token(1), classic)).code);

  assert.deepEqual(matchmaking.search(token(3), classic), waiting);
  advance(10_000);
  assert.deepEqual(matchmaking.search(token(4), classic), waiting);
});

test('cancellation defeats delayed searches and closes a just-assigned room', () => {
  const { matchmaking } = setup();
  matchmaking.cancel(token(1));
  assert.deepEqual(matchmaking.search(token(1), classic), cancelled);
  assert.deepEqual(matchmaking.search(token(2), classic), waiting);
  matched(matchmaking.search(token(3), classic));
  matchmaking.cancel(token(2));
  assert.deepEqual(matchmaking.search(token(2), classic), cancelled);
  assert.equal(matched(matchmaking.search(token(3), classic)).room.phase, 'closed');
  assert.deepEqual(matchmaking.search(token(4), classic), waiting);
  matchmaking.cancel(token(4));
  assert.deepEqual(matchmaking.search(token(4), classic), cancelled);
});

test('expired cancellation records free capacity without evicting current cancellations', () => {
  const { matchmaking, advance } = setup();
  for (let id = 1; id <= 1_024; id++) matchmaking.cancel(token(id));
  assert.throws(() => matchmaking.search(token(1_025), classic), { code: 'capacity' });
  advance(59_999);
  assert.deepEqual(matchmaking.search(token(1), classic), cancelled);
  advance(1);
  assert.deepEqual(matchmaking.search(token(1_025), classic), waiting);
});

test('FIFO order survives capacity failure and repeated heartbeats', () => {
  const { rooms, now } = setup();
  let full = true;
  const matchmaking = createMatchmaking({
    ...rooms,
    createMatched(preferences) {
      if (full) throw new RoomError('capacity');
      return rooms.createMatched(preferences);
    },
  }, { now });

  assert.deepEqual(matchmaking.search(token(1), classic), waiting);
  assert.throws(() => matchmaking.search(token(2), classic), { code: 'capacity' });
  assert.throws(() => matchmaking.search(token(3), classic), { code: 'capacity' });
  assert.throws(() => matchmaking.search(token(1), classic), { code: 'capacity' });
  full = false;
  assert.deepEqual(matchmaking.search(token(3), classic), waiting);
  const oldest = matched(matchmaking.search(token(2), classic));
  assert.equal(matched(matchmaking.search(token(1), classic)).code, oldest.code);
  assert.deepEqual(matchmaking.search(token(3), classic), waiting);
});

test('search rejects malformed tokens and preferences without moving a waiting captain', () => {
  const { matchmaking } = setup();
  assert.throws(() => matchmaking.search('secret', classic), { code: 'bad_request' });
  assert.throws(() => matchmaking.cancel('secret'), { code: 'bad_request' });
  assert.throws(() => matchmaking.search(token(1), expanded(5)), { code: 'bad_request' });
  assert.throws(() => matchmaking.search(token(1), expanded(6.5)), { code: 'bad_request' });
  assert.deepEqual(matchmaking.search(token(1), classic), waiting);
  assert.throws(() => matchmaking.search(token(1), expanded(6)), { code: 'conflict' });
  assert.deepEqual(matchmaking.search(token(2), expanded(6)), waiting);
  matched(matchmaking.search(token(3), classic));
});

test('a captain cannot pair with their own ticket or change its identity on retry', () => {
  const { rooms, matchmaking } = setup();
  assert.deepEqual(matchmaking.search(token(1), classic, 'port'), waiting);
  assert.throws(() => matchmaking.search(token(2), classic, 'port'), { code: 'conflict' });
  assert.throws(() => matchmaking.search(token(1), classic, 'starboard'), { code: 'unauthorized' });
  assert.throws(() => matchmaking.search(token(1), classic), { code: 'unauthorized' });
  const guest = matched(matchmaking.search(token(3), classic, 'starboard'));
  const host = matched(matchmaking.search(token(1), classic, 'port'));
  assert.equal(host.code, guest.code);
  assert.throws(() => matchmaking.search(token(1), classic, 'starboard'), { code: 'unauthorized' });
  rooms.command(host.code, host.token, { kind: 'leave' });
  assert.deepEqual(matchmaking.search(token(2), classic, 'port'), waiting);
});
