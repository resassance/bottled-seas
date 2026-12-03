import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomFleet, shipCells, type Cell, type Ship } from '../game/classic.ts';
import type { FleetLoadout } from '../game/loadout.ts';
import type { OnlineMode, RoomErrorCode, RoomSession } from './protocol.ts';
import { createRooms, RoomError } from './rooms.ts';

type Rooms = ReturnType<typeof createRooms>;
const classicPlayer = randomFleet(() => 0);
const classicEnemy = randomFleet(() => .99);
const playerLoadout: FleetLoadout = { ships: ['rowboat', 'schooner', 'galleon'], equipment: 'none' };
const enemyLoadout: FleetLoadout = { ships: ['launch', 'frigate', 'moonrunner'], equipment: 'none' };
const expandedPlayer: Ship[] = [
  { id: 0, length: 1, start: { row: 1, col: 1 }, orientation: 'horizontal' },
  { id: 1, length: 2, start: { row: 4, col: 2 }, orientation: 'horizontal' },
  { id: 2, length: 4, start: { row: 7, col: 4 }, orientation: 'horizontal' },
];
const expandedEnemy: Ship[] = [
  { id: 0, length: 1, start: { row: 1, col: 1 }, orientation: 'horizontal' },
  { id: 1, length: 3, start: { row: 4, col: 2 }, orientation: 'horizontal' },
  { id: 2, length: 3, start: { row: 7, col: 4 }, orientation: 'horizontal' },
];

function rejects(code: RoomErrorCode) {
  return (error: unknown) => error instanceof RoomError && error.code === code;
}

function read(rooms: Rooms, session: RoomSession) {
  return rooms.read(session.code, session.token);
}

function send(rooms: Rooms, session: RoomSession, command: unknown) {
  return rooms.command(session.code, session.token, command);
}

function play(rooms: Rooms, session: RoomSession, action: unknown) {
  const { round, revision } = read(rooms, session);
  return send(rooms, session, { kind: 'action', round, revision, action });
}

function setUp(mode: OnlineMode = 'classic') {
  const rooms = createRooms({ now: () => 0 });
  const host = rooms.create(mode);
  const guest = rooms.join(host.code);
  if (mode === 'classic') {
    send(rooms, host, { kind: 'ready', round: 1, ships: classicPlayer });
    send(rooms, guest, { kind: 'ready', round: 1, ships: classicEnemy });
  } else {
    send(rooms, host, { kind: 'ready', round: 1, ships: expandedPlayer, loadout: playerLoadout });
    send(rooms, guest, { kind: 'ready', round: 1, ships: expandedEnemy, loadout: enemyLoadout });
  }
  return { rooms, host, guest };
}

test('room credentials are independent and an invitation admits only one guest', () => {
  const rooms = createRooms();
  const host = rooms.create('classic');
  const second = rooms.create('expanded');
  assert.match(host.code, /^[A-Z0-9]{6}$/);
  assert.notEqual(host.code, second.code);
  assert.equal(host.room.phase, 'waiting');
  assert.equal(host.room.peer, null);
  const guest = rooms.join(` ${host.code.toLowerCase()} `);
  assert.equal(guest.code, host.code);
  assert.notEqual(guest.token, host.token);
  assert.equal(guest.room.phase, 'placement');
  assert.throws(() => rooms.join(host.code), rejects('full'));
  assert.throws(() => rooms.read(host.code, second.token), rejects('unauthorized'));
  assert.throws(() => rooms.read(host.code, ''), rejects('unauthorized'));
  assert.throws(() => rooms.join('bad!'), rejects('bad_request'));
});

test('room reactions require active seats, an authenticated sender and a predefined phrase', () => {
  let now = 0;
  const rooms = createRooms({ now: () => now });
  const host = rooms.create('classic');
  const outsider = rooms.create('classic');
  const reaction = { kind: 'reaction', round: 1, reaction: 'greeting' };
  assert.equal(host.room.reactions, undefined);
  assert.throws(() => send(rooms, host, reaction), rejects('peer_offline'));

  const guest = rooms.join(host.code);
  assert.equal(guest.room.reactions?.canSend, true);
  assert.throws(() => rooms.command(host.code, outsider.token, reaction), rejects('unauthorized'));
  assert.throws(() => send(rooms, host, { ...reaction, reaction: 'custom phrase' }), rejects('bad_request'));
  assert.equal(read(rooms, guest).reactions?.peer, undefined);

  now = 8000;
  assert.equal(read(rooms, host).reactions?.canSend, false);
  assert.throws(() => send(rooms, host, reaction), rejects('peer_offline'));
  assert.equal(read(rooms, guest).reactions?.canSend, true);
  assert.equal(send(rooms, guest, { kind: 'leave' }).reactions, undefined);
  assert.throws(() => send(rooms, host, reaction), rejects('conflict'));
});

test('room reactions are rate limited per seat and removed from the view at expiry', () => {
  let now = 0;
  const rooms = createRooms({ now: () => now });
  const host = rooms.create('classic');
  const guest = rooms.join(host.code);
  const greeting = { kind: 'reaction', round: 1, reaction: 'greeting' };
  const hostView = send(rooms, host, greeting);
  const greetingEvent = hostView.reactions?.self;
  assert.deepEqual(greetingEvent, { id: 1, kind: 'greeting' });
  assert.equal(hostView.reactions?.canSend, false);
  assert.deepEqual(read(rooms, guest).reactions?.peer, greetingEvent);

  const reply = send(rooms, guest, { ...greeting, reaction: 'thanks' });
  assert.deepEqual(reply.reactions?.self, { id: 2, kind: 'thanks' });
  assert.deepEqual(reply.reactions?.peer, greetingEvent);
  now = 2999;
  assert.throws(() => send(rooms, host, greeting), rejects('reaction_cooldown'));
  assert.deepEqual(read(rooms, guest).reactions?.peer, greetingEvent);

  now = 3000;
  assert.equal(read(rooms, host).reactions?.canSend, true);
  const next = send(rooms, host, { ...greeting, reaction: 'nice-shot' });
  assert.deepEqual(next.reactions?.self, { id: 3, kind: 'nice-shot' });
  now = 6000;
  const current = read(rooms, host);
  assert.equal(current.reactions?.peer, undefined);
  assert.deepEqual(current.reactions?.self, next.reactions?.self);
  assert.equal(read(rooms, guest).reactions?.self, undefined);
  now = 9000;
  assert.equal(read(rooms, host).reactions?.self, undefined);
});

test('an out-of-turn reaction preserves the pending shot revision and the hidden battle projection', () => {
  const { rooms, host, guest } = setUp('expanded');
  const before = read(rooms, host);
  const guestBefore = read(rooms, guest);
  const reaction = send(rooms, guest, { kind: 'reaction', round: 1, reaction: 'nice-shot' });
  assert.equal(reaction.revision, before.revision);
  assert.deepEqual(reaction.battle, guestBefore.battle);
  const hostView = read(rooms, host);
  assert.deepEqual(hostView.battle, before.battle);
  assert.deepEqual(hostView.reactions?.peer, reaction.reactions?.self);
  const shot = send(rooms, host, {
    kind: 'action', round: 1, revision: before.revision, action: { kind: 'shot', cell: shipCells(expandedEnemy[1]!)[0] },
  });
  assert.equal(shot.revision, before.revision + 1);
  assert.equal(shot.battle?.enemy.shots[0]?.result, 'hit');
  assert.deepEqual(shot.battle?.enemy.ships, []);
  assert.deepEqual(shot.reactions?.peer, reaction.reactions?.self);
});

test('the rematch resets reactions and rejects delivery into a different round', () => {
  const { rooms, host, guest } = setUp();
  for (const cell of classicEnemy.flatMap(shipCells)) play(rooms, host, { kind: 'shot', cell });
  const reaction = { kind: 'reaction', round: 1, reaction: 'good-game' };
  const finished = send(rooms, guest, reaction);
  assert.equal(finished.phase, 'finished');
  assert.equal(finished.reactions?.self?.kind, 'good-game');
  send(rooms, host, { kind: 'rematch', round: 1 });
  const replay = send(rooms, guest, { kind: 'rematch', round: 1 });
  assert.equal(replay.round, 2);
  assert.equal(replay.phase, 'placement');
  assert.deepEqual(replay.reactions, { canSend: true });
  assert.deepEqual(read(rooms, host).reactions, replay.reactions);
  assert.throws(() => send(rooms, guest, reaction), rejects('conflict'));
  const next = send(rooms, guest, { ...reaction, round: 2 });
  assert.ok(next.reactions!.self!.id > finished.reactions!.self!.id);
});

test('a captain can ready while waiting and only sees their own saved fleet', () => {
  const rooms = createRooms();
  const host = rooms.create('classic');
  const malformed = [...classicPlayer];
  malformed[0] = { ...classicPlayer[0]!, start: { row: 0, col: 10 } };
  assert.throws(() => send(rooms, host, { kind: 'ready', round: 1, ships: malformed }), rejects('invalid_fleet'));
  assert.throws(() => send(rooms, host, { kind: 'ready', round: 1, ships: Array(10) }), rejects('invalid_fleet'));
  assert.equal(read(rooms, host).self.ready, false);
  const ready = send(rooms, host, { kind: 'ready', round: 1, ships: classicPlayer });
  assert.equal(ready.phase, 'waiting');
  assert.deepEqual(ready.self.ships, classicPlayer);
  ready.self.ships![0]!.start.row = 19;
  const guest = rooms.join(host.code);
  assert.equal(guest.room.peer?.ready, true);
  assert.equal(guest.room.self.ships, undefined);
  assert.equal(guest.room.battle, undefined);
  assert.deepEqual(read(rooms, host).self.ships, classicPlayer);
});

test('classic shots are authoritative, retries are rejected and unsunk ships stay hidden', () => {
  const { rooms, host, guest } = setUp();
  const initial = read(rooms, host);
  assert.equal(initial.battle?.turn, 'player');
  assert.deepEqual(initial.battle?.enemy.ships, []);
  assert.equal(read(rooms, guest).battle?.turn, 'enemy');
  const firstShip = classicEnemy[0]!;
  const decks = shipCells(firstShip);
  const action = { kind: 'shot', cell: decks[0]! };
  assert.throws(() => play(rooms, guest, action), rejects('invalid_action'));
  const payload = { kind: 'action', round: 1, revision: initial.revision, action };
  const hit = send(rooms, host, payload);
  assert.equal(hit.battle?.turn, 'player');
  assert.deepEqual(hit.battle?.enemy.shots, [{ cell: decks[0], result: 'hit' }]);
  assert.deepEqual(hit.battle?.events, [{ side: 'player', kind: 'shot', cell: decks[0], shots: hit.battle?.enemy.shots }]);
  assert.deepEqual(hit.battle?.enemy.ships, []);
  assert.throws(() => send(rooms, host, payload), rejects('conflict'));
  assert.throws(() => play(rooms, host, action), rejects('invalid_action'));
  assert.throws(() => play(rooms, host, { kind: 'shot', cell: { row: 11, col: 0 } }), rejects('invalid_action'));
  for (const cell of decks.slice(1)) play(rooms, host, { kind: 'shot', cell });
  assert.deepEqual(read(rooms, host).battle?.enemy.ships, [firstShip]);
  assert.equal(read(rooms, guest).battle?.events[0]?.side, 'enemy');
});

test('winning and losing projections agree and both votes are needed for an alternating rematch', () => {
  const { rooms, host, guest } = setUp();
  for (const cell of classicEnemy.flatMap(shipCells)) play(rooms, host, { kind: 'shot', cell });
  const win = read(rooms, host);
  assert.equal(win.phase, 'finished');
  assert.equal(win.battle?.winner, 'player');
  assert.equal(read(rooms, guest).battle?.winner, 'enemy');
  assert.deepEqual(read(rooms, guest).battle?.enemy.ships, []);
  const vote = { kind: 'rematch', round: 1 };
  const waiting = send(rooms, host, vote);
  assert.equal(waiting.self.rematch, true);
  assert.equal(waiting.phase, 'finished');
  assert.equal(send(rooms, host, vote).revision, waiting.revision);
  const newRound = send(rooms, guest, vote);
  assert.equal(newRound.round, 2);
  assert.equal(newRound.phase, 'placement');
  assert.equal(newRound.self.ready, false);
  assert.equal(newRound.battle, undefined);
  assert.throws(() => send(rooms, host, vote), rejects('conflict'));
  send(rooms, host, { kind: 'ready', round: 2, ships: classicPlayer });
  send(rooms, guest, { kind: 'ready', round: 2, ships: classicEnemy });
  assert.equal(read(rooms, host).battle?.turn, 'enemy');
  assert.equal(read(rooms, guest).battle?.turn, 'player');
});

test('a finished public round records the authoritative winner once, including on rematch', () => {
  const results: string[][] = [];
  const rooms = createRooms({ now: () => 0, onResult: (...result) => { results.push(result); } });
  const [host, guest] = rooms.createMatched({ mode: 'classic' }, ['port', 'starboard']);
  assert.equal(JSON.stringify(host).includes('starboard'), false);
  for (const round of [1, 2]) {
    send(rooms, host, { kind: 'ready', round, ships: classicPlayer });
    send(rooms, guest, { kind: 'ready', round, ships: classicEnemy });
    const shooter = round === 1 ? host : guest;
    const targets = (round === 1 ? classicEnemy : classicPlayer).flatMap(shipCells);
    for (const cell of targets.slice(0, -1)) play(rooms, shooter, { kind: 'shot', cell });
    assert.equal(results.length, round - 1);
    const { revision } = read(rooms, shooter);
    const finish = { kind: 'action', round, revision, action: { kind: 'shot', cell: targets.at(-1) } };
    assert.equal(send(rooms, shooter, finish).phase, 'finished');
    assert.throws(() => send(rooms, shooter, finish), rejects('conflict'));
    assert.equal(results.length, round);
    if (round === 1) {
      send(rooms, host, { kind: 'rematch', round });
      send(rooms, guest, { kind: 'rematch', round });
    }
  }
  assert.deepEqual(results.map(([, winner, loser]) => [winner, loser]), [['port', 'starboard'], ['starboard', 'port']]);
  assert.notEqual(results[0]![0], results[1]![0]);
});

test('the finishing action can be retried after persistence fails', () => {
  const eventIds: string[] = [];
  const rooms = createRooms({ now: () => 0, onResult: id => {
    eventIds.push(id);
    if (eventIds.length === 1) throw new Error('database busy');
  } });
  const [host, guest] = rooms.createMatched({ mode: 'classic' }, ['port', 'starboard']);
  send(rooms, host, { kind: 'ready', round: 1, ships: classicPlayer });
  send(rooms, guest, { kind: 'ready', round: 1, ships: classicEnemy });
  const targets = classicEnemy.flatMap(shipCells);
  for (const cell of targets.slice(0, -1)) play(rooms, host, { kind: 'shot', cell });
  const before = read(rooms, host);
  const finish = { kind: 'action', round: 1, revision: before.revision, action: { kind: 'shot', cell: targets.at(-1) } };
  assert.throws(() => send(rooms, host, finish), /database busy/);
  assert.deepEqual(read(rooms, host), before);
  assert.equal(send(rooms, host, finish).phase, 'finished');
  assert.equal(eventIds[0], eventIds[1]);
});

test('private, anonymous and abandoned rounds do not record an outcome', () => {
  const rooms = createRooms({ now: () => 0, onResult: () => assert.fail('unexpected result') });
  const privateHost = rooms.create('classic');
  const pairs = [[privateHost, rooms.join(privateHost.code)],
    rooms.createMatched({ mode: 'classic' }, ['port', undefined]),
    rooms.createMatched({ mode: 'classic' }, ['port', 'starboard'])];
  for (const [host, guest] of pairs) {
    send(rooms, host!, { kind: 'ready', round: 1, ships: classicPlayer });
    send(rooms, guest!, { kind: 'ready', round: 1, ships: classicEnemy });
  }
  for (const [host] of pairs.slice(0, 2)) {
    for (const cell of classicEnemy.flatMap(shipCells)) play(rooms, host!, { kind: 'shot', cell });
    assert.equal(read(rooms, host!).phase, 'finished');
  }
  assert.equal(send(rooms, pairs[2]![1]!, { kind: 'leave' }).phase, 'closed');
});

test('expanded readiness validates and canonicalizes data before matching deck totals', () => {
  const rooms = createRooms();
  const host = rooms.create('expanded');
  const guest = rooms.join(host.code);
  const ships = [...expandedPlayer].reverse().map(ship => ({ ...ship, privateNote: 'omit' }));
  const loadout = { ...playerLoadout, privateNote: 'omit' };
  send(rooms, host, { kind: 'ready', round: 1, ships, loadout });
  assert.deepEqual(read(rooms, host).self.loadout, playerLoadout);
  assert.deepEqual(read(rooms, host).self.ships, expandedPlayer);
  const waiting = read(rooms, guest);
  assert.equal(waiting.peer?.decks, 7);
  assert.deepEqual(Object.keys(waiting.peer!).sort(), ['connected', 'decks', 'ready', 'rematch']);
  const shorterLoadout: FleetLoadout = { ships: ['launch', 'frigate', 'brig'], equipment: 'none' };
  const shorterFleet = [...expandedEnemy.slice(0, 2), { ...expandedEnemy[2]!, length: 2 }];
  assert.throws(() => send(rooms, guest, { kind: 'ready', round: 1, ships: shorterFleet, loadout: shorterLoadout }), rejects('deck_mismatch'));
  assert.equal(read(rooms, guest).self.ready, false);
  const accepted = send(rooms, guest, { kind: 'ready', round: 1, ships: expandedEnemy, loadout: enemyLoadout });
  assert.equal(accepted.phase, 'battle');
  assert.deepEqual(accepted.battle?.expanded?.loadout, enemyLoadout);
  assert.deepEqual(accepted.battle?.enemyModels, {});
});

test('unready frees a captain to match their peer’s deck count before battle', () => {
  const rooms = createRooms();
  const host = rooms.create('expanded');
  const guest = rooms.join(host.code);
  const larger: FleetLoadout = { ships: ['rowboat', 'frigate', 'galleon'], equipment: 'none' };
  const largerFleet = expandedPlayer.map(ship => ship.id === 1 ? { ...ship, length: 3 } : ship);
  const hostReady = send(rooms, host, { kind: 'ready', round: 1, ships: largerFleet, loadout: larger });
  const ready = { kind: 'ready', round: 1, ships: expandedEnemy, loadout: enemyLoadout };
  assert.throws(() => send(rooms, guest, ready), rejects('deck_mismatch'));
  const editable = send(rooms, host, { kind: 'unready', round: 1 });
  assert.equal(editable.self.ready, false);
  assert.equal(editable.self.ships, undefined);
  assert.equal(editable.self.loadout, undefined);
  assert.ok(editable.revision > hostReady.revision);
  assert.equal(send(rooms, guest, ready).phase, 'placement');
  assert.equal(send(rooms, host, { kind: 'unready', round: 1 }).peer?.ready, true);
  const resumed = send(rooms, host, { kind: 'ready', round: 1, ships: expandedPlayer, loadout: playerLoadout });
  assert.equal(resumed.phase, 'battle');
  assert.throws(() => send(rooms, host, { kind: 'unready', round: 1 }), rejects('conflict'));
});

test('expanded snapshots hide sonar and guards, and reveal a model only on sinking', () => {
  const { rooms, host, guest } = setUp('expanded');
  const center = { row: 1, col: 1 };
  const sonar = play(rooms, host, { kind: 'ability', shipId: 0, cell: center });
  assert.equal(sonar.battle?.events[0]?.detected, true);
  assert.deepEqual(read(rooms, guest).battle?.events, []);
  play(rooms, host, { kind: 'shot', cell: { row: 9, col: 0 } });
  const smoke = play(rooms, guest, { kind: 'ability', shipId: 0 });
  assert.deepEqual(smoke.battle?.expanded?.smoke, [0]);
  assert.deepEqual(read(rooms, host).battle?.expanded?.smoke, []);
  assert.deepEqual(read(rooms, host).battle?.events.map(event => event.kind), ['sonar', 'shot']);
  play(rooms, guest, { kind: 'shot', cell: { row: 9, col: 9 } });
  const blocked = play(rooms, host, { kind: 'shot', cell: center });
  assert.equal(blocked.battle?.events.at(-1)?.kind, 'blocked');
  assert.deepEqual(blocked.battle?.enemy.shots, [{ cell: { row: 9, col: 0 }, result: 'miss' }]);
  assert.deepEqual(blocked.battle?.enemyModels, {});
  assert.deepEqual(read(rooms, guest).battle?.expanded?.smoke, []);
  play(rooms, guest, { kind: 'shot', cell: { row: 9, col: 8 } });
  const sunk = play(rooms, host, { kind: 'shot', cell: center });
  assert.deepEqual(sunk.battle?.enemyModels, { 0: 'launch' });
  assert.deepEqual(sunk.battle?.enemy.ships, [expandedEnemy[0]]);
});

test('opposing barrage log omits the source and intended geometry, retaining real outcomes', () => {
  const { rooms, host, guest } = setUp('expanded');
  const shotAt: Cell = { row: 4, col: 1 };
  const barrage = play(rooms, host, { kind: 'ability', shipId: 2, cell: shotAt });
  assert.equal(barrage.battle?.events.at(-1)?.shipId, 2);
  assert.deepEqual(barrage.battle?.events.at(-1)?.cells, [shotAt, { row: 4, col: 2 }]);
  assert.deepEqual(read(rooms, guest).battle?.events.at(-1), {
    side: 'enemy', kind: 'barrage', shots: [{ cell: shotAt, result: 'miss' }, { cell: { row: 4, col: 2 }, result: 'hit' }],
  });
});

test('heartbeat pauses moves, reconnect resumes without a revision change, leaving closes both views', () => {
  let time = 0;
  const rooms = createRooms({ now: () => time });
  const host = rooms.create('classic');
  const guest = rooms.join(host.code);
  send(rooms, host, { kind: 'ready', round: 1, ships: classicPlayer });
  const battle = send(rooms, guest, { kind: 'ready', round: 1, ships: classicEnemy });
  time = 9500;
  assert.equal(read(rooms, host).peer?.connected, false);
  const action = { kind: 'action', round: 1, revision: battle.revision, action: { kind: 'shot', cell: shipCells(classicEnemy[0]!)[0]! } };
  assert.throws(() => send(rooms, host, action), rejects('peer_offline'));
  assert.equal(read(rooms, guest).revision, battle.revision);
  assert.equal(read(rooms, host).peer?.connected, true);
  assert.equal(send(rooms, host, action).battle?.enemy.shots.length, 1);
  assert.equal(send(rooms, guest, { kind: 'leave' }).phase, 'closed');
  assert.equal(read(rooms, host).phase, 'closed');
  assert.throws(() => rooms.join(host.code), rejects('not_found'));
  time += 2 * 60 * 60 * 1000 + 1;
  assert.throws(() => read(rooms, host), rejects('not_found'));
});

test('room capacity preserves live invitations and frees expired entries', () => {
  let time = 0;
  const rooms = createRooms({ now: () => time });
  const first = rooms.create('classic');
  for (let i = 1; i < 256; i++) rooms.create('classic');
  assert.throws(() => rooms.create('classic'), rejects('capacity'));
  assert.equal(read(rooms, first).phase, 'waiting');
  time += 2 * 60 * 60 * 1000;
  assert.equal(rooms.create('expanded').room.phase, 'waiting');
  assert.throws(() => read(rooms, first), rejects('not_found'));
});
