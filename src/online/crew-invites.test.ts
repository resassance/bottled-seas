import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomFleet } from '../game/classic.ts';
import { createCrewInvites } from './crew-invites.ts';
import type { RoomErrorCode } from './protocol.ts';
import { createRooms, RoomError } from './rooms.ts';

function fails(code: RoomErrorCode) {
  return (error: unknown) => error instanceof RoomError && error.code === code;
}

function setUp() {
  let time = 0;
  let friends = true;
  const now = () => time;
  const rooms = createRooms({ now });
  const invites = createCrewInvites(rooms, (a, b) => friends && [a, b].sort().join(':') === 'hazel:juniper', { now });
  return {
    rooms, invites,
    advance: (milliseconds: number) => { time += milliseconds; },
    unfriend: () => { friends = false; },
    refriend: () => { friends = true; },
  };
}

test('a friend invitation is shared as an incoming and outgoing row without allocating a room', () => {
  const { invites } = setUp();
  assert.throws(() => invites.send('hazel', 'hazel', 'classic'), fails('bad_request'));
  assert.throws(() => invites.send('hazel', 'stranger', 'classic'), fails('not_found'));
  invites.send('hazel', 'juniper', 'expanded');
  const outgoing = invites.list('hazel')[0]!;
  assert.deepEqual(outgoing, {
    id: outgoing.id, otherId: 'juniper', mode: 'expanded', direction: 'out', accepted: false,
  });
  assert.deepEqual(invites.list('juniper'), [{
    id: outgoing.id, otherId: 'hazel', mode: 'expanded', direction: 'in', accepted: false,
  }]);
  assert.equal(invites.list('stranger').length, 0);
  assert.throws(() => invites.join('stranger', outgoing.id), fails('not_found'));
  assert.throws(() => invites.dismiss('stranger', outgoing.id), fails('not_found'));
  assert.throws(() => invites.join('hazel', outgoing.id), fails('conflict'));
  invites.send('hazel', 'juniper', 'expanded');
  invites.send('juniper', 'hazel', 'classic');
  assert.deepEqual(invites.list('hazel'), [outgoing]);
});

test('guest acceptance reserves both seats in one private room and rejoining restores only your latest view', () => {
  const { invites, rooms } = setUp();
  invites.send('hazel', 'juniper', 'classic');
  const { id } = invites.list('juniper')[0]!;
  const guest = invites.join('juniper', id);
  const host = invites.join('hazel', id);
  assert.equal(host.code, guest.code);
  assert.notEqual(host.token, guest.token);
  assert.equal(host.room.phase, 'placement');
  assert.equal(guest.room.mode, 'classic');
  assert.equal(host.room.matchmaking, undefined);
  assert.throws(() => rooms.join(host.code), fails('full'));
  assert.ok(invites.list('hazel')[0]?.accepted);
  assert.ok(invites.list('juniper')[0]?.accepted);
  assert.equal(JSON.stringify(invites.list('hazel')).includes(guest.token), false);
  assert.equal(JSON.stringify(host).includes(guest.token), false);
  assert.equal(JSON.stringify(guest).includes(host.token), false);
  rooms.command(host.code, host.token, { kind: 'ready', round: 1, ships: randomFleet(() => 0.5) });

  const returned = invites.join('juniper', id);
  assert.equal(returned.code, guest.code);
  assert.equal(returned.token, guest.token);
  assert.equal(returned.room.peer?.ready, true);
  assert.equal(returned.room.self.ships, undefined);
  assert.equal(invites.join('hazel', id).token, host.token);
});

test('an accepted invitation is hidden only for the captain who dismisses it', () => {
  const { invites, rooms } = setUp();
  invites.send('hazel', 'juniper', 'expanded');
  const { id } = invites.list('hazel')[0]!;
  const guest = invites.join('juniper', id);
  invites.dismiss('hazel', id);
  assert.deepEqual(invites.list('hazel'), []);
  assert.equal(invites.list('juniper')[0]?.accepted, true);
  assert.throws(() => invites.join('hazel', id), fails('not_found'));
  invites.dismiss('juniper', id);
  assert.deepEqual(invites.list('juniper'), []);
  assert.equal(rooms.read(guest.code, guest.token).phase, 'placement');
});

test('sending to the same friend again reveals a hidden invite for their still-open room', () => {
  const { invites } = setUp();
  invites.send('hazel', 'juniper', 'classic');
  const { id } = invites.list('hazel')[0]!;
  const guest = invites.join('juniper', id);
  invites.dismiss('hazel', id);
  assert.equal(invites.list('hazel').length, 0);
  invites.send('hazel', 'juniper', 'expanded');
  assert.deepEqual(invites.list('hazel'), [{ id, otherId: 'juniper', mode: 'classic', direction: 'out', accepted: true }]);
  assert.equal(invites.join('hazel', id).code, guest.code);
});

test('pending cancellation, removal of a friendship, and expiry prevent joining', () => {
  const { invites, advance, unfriend } = setUp();
  invites.send('hazel', 'juniper', 'classic');
  const { id: cancelled } = invites.list('hazel')[0]!;
  invites.dismiss('juniper', cancelled);
  assert.deepEqual(invites.list('hazel'), []);
  assert.throws(() => invites.join('juniper', cancelled), fails('not_found'));

  invites.send('hazel', 'juniper', 'classic');
  const { id: expired } = invites.list('hazel')[0]!;
  advance(600_000);
  assert.deepEqual(invites.list('juniper'), []);
  assert.throws(() => invites.join('juniper', expired), fails('not_found'));

  invites.send('hazel', 'juniper', 'classic');
  const { id: disconnected } = invites.list('hazel')[0]!;
  unfriend();
  assert.throws(() => invites.join('juniper', disconnected), fails('not_found'));
  assert.deepEqual(invites.list('hazel'), []);
  assert.throws(() => invites.send('hazel', 'juniper', 'expanded'), fails('not_found'));
});

test('removing a friend hides an accepted invitation while the room stays open', () => {
  const { invites, rooms, unfriend } = setUp();
  invites.send('hazel', 'juniper', 'classic');
  const { id } = invites.list('hazel')[0]!;
  const guest = invites.join('juniper', id);
  unfriend();
  assert.deepEqual(invites.list('hazel'), []);
  assert.deepEqual(invites.list('juniper'), []);
  assert.throws(() => invites.join('hazel', id), fails('not_found'));
  assert.equal(rooms.read(guest.code, guest.token).phase, 'placement');
});

test('a hidden invite is discarded when the captain removes and re-adds the friend', () => {
  const { invites, unfriend, refriend } = setUp();
  invites.send('hazel', 'juniper', 'classic');
  const { id } = invites.list('hazel')[0]!;
  invites.join('juniper', id);
  invites.dismiss('hazel', id);
  unfriend();
  assert.deepEqual(invites.list('hazel'), []);
  refriend();
  assert.deepEqual(invites.list('juniper'), []);
});

test('expired invites free capacity and retrying an existing pair does not consume capacity', () => {
  let time = 0;
  const now = () => time;
  const invites = createCrewInvites(createRooms({ now }), () => true, { now });
  for (let index = 0; index < 256; index += 1) {
    invites.send('captain-' + Math.floor(index / 16), 'friend-' + index, 'classic');
  }
  invites.send('captain-0', 'friend-0', 'expanded');
  assert.throws(() => invites.send('captain-256', 'friend-256', 'classic'), fails('capacity'));
  assert.equal(invites.list('captain-0').length, 16);
  time = 600_000;
  invites.send('captain-0', 'friend-256', 'classic');
  assert.equal(invites.list('captain-0').length, 1);
});

test('one captain cannot fill the entire invitation store', () => {
  const invites = createCrewInvites(createRooms(), () => true);
  for (let index = 0; index < 16; index += 1) invites.send('hazel', 'friend-' + index, 'classic');
  assert.throws(() => invites.send('hazel', 'juniper', 'classic'), fails('capacity'));
  assert.doesNotThrow(() => invites.send('morgan', 'juniper', 'classic'));
});

test('leaving a reserved room removes its old invitation and allows an immediate new invitation', () => {
  const { invites, rooms } = setUp();
  invites.send('hazel', 'juniper', 'classic');
  const { id } = invites.list('hazel')[0]!;
  const guest = invites.join('juniper', id);
  rooms.command(guest.code, guest.token, { kind: 'leave' });
  assert.deepEqual(invites.list('juniper'), []);
  assert.throws(() => invites.join('hazel', id), fails('not_found'));
  invites.send('hazel', 'juniper', 'expanded');
  const next = invites.list('juniper')[0]!;
  assert.notEqual(next.id, id);
  assert.equal(next.mode, 'expanded');
  assert.equal(next.accepted, false);
  const nextRoom = invites.join('juniper', next.id);
  rooms.command(nextRoom.code, nextRoom.token, { kind: 'leave' });
  invites.send('hazel', 'juniper', 'classic');
  assert.notEqual(invites.list('juniper')[0]?.id, next.id);
});

test('a failed reservation leaves the invitation pending and acceptance renews its handoff lifetime', () => {
  let time = 0;
  let unavailable = true;
  const now = () => time;
  const rooms = createRooms({ now });
  const invites = createCrewInvites({
    createInvited(mode) {
      if (unavailable) throw new RoomError('capacity');
      return rooms.createInvited(mode);
    },
    isOpen: rooms.isOpen,
    read: rooms.read,
  }, () => true, { now });
  invites.send('hazel', 'juniper', 'classic');
  const { id } = invites.list('hazel')[0]!;
  assert.throws(() => invites.join('juniper', id), fails('capacity'));
  assert.equal(invites.list('hazel')[0]?.accepted, false);

  unavailable = false;
  time = 590_000;
  const guest = invites.join('juniper', id);
  time = 601_000;
  assert.equal(invites.join('hazel', id).code, guest.code);
});
