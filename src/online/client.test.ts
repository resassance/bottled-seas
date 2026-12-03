import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoomRequestError, requestCaptain, requestMatchmaking, requestRoom } from './client.ts';

test('a room action uses an authenticated same-origin JSON request', async () => {
  const transport: typeof fetch = async (input, options) => {
    assert.equal(input, '/api/rooms/ABC123');
    assert.equal(options?.method, 'POST');
    assert.equal(new Headers(options?.headers).get('authorization'), 'Bearer test-token');
    assert.equal(options?.cache, 'no-store');
    assert.deepEqual(JSON.parse(String(options?.body)), { kind: 'rematch', round: 2 });
    return Response.json({ round: 3 });
  };
  assert.deepEqual(await requestRoom('ABC123', { kind: 'rematch', round: 2 }, 'test-token', undefined, transport), { round: 3 });
});

test('matchmaking search and cancellation use separate authenticated POST routes', async () => {
  const token = 'a'.repeat(64);
  const requests: unknown[] = [];
  const transport: typeof fetch = async (input, options) => {
    assert.equal(options?.method, 'POST');
    assert.equal(new Headers(options?.headers).get('authorization'), `Bearer ${token}`);
    assert.equal(options?.cache, 'no-store');
    requests.push([input, JSON.parse(String(options?.body))]);
    return Response.json({ phase: requests.length === 1 ? 'waiting' : 'cancelled' });
  };
  assert.deepEqual(await requestMatchmaking(token, { mode: 'expanded', decks: 7 }, undefined, transport), { phase: 'waiting' });
  assert.deepEqual(await requestMatchmaking(token, undefined, undefined, transport), { phase: 'cancelled' });
  assert.deepEqual(requests, [['/api/matchmaking', { mode: 'expanded', decks: 7 }], ['/api/matchmaking/cancel', {}]]);
});

test('captain identity and queue ticket travel in separate headers', async () => {
  const captain = 'a'.repeat(64);
  const ticket = 'b'.repeat(64);
  const transport: typeof fetch = async (input, options) => {
    const headers = new Headers(options?.headers);
    assert.equal(input, '/api/matchmaking');
    assert.equal(headers.get('authorization'), `Bearer ${ticket}`);
    assert.equal(headers.get('x-captain-key'), captain);
    assert.equal(String(options?.body).includes(captain), false);
    return Response.json({ phase: 'waiting' });
  };
  await requestMatchmaking(ticket, { mode: 'classic' }, undefined, transport, captain);
  const stats = await requestCaptain(captain, undefined, async (input, options) => {
    assert.equal(input, '/api/captain');
    assert.equal(options?.method, 'GET');
    assert.equal(new Headers(options?.headers).get('authorization'), `Bearer ${captain}`);
    return Response.json({ played: 1, wins: 1, losses: 0, points: 2 });
  });
  assert.equal(stats.points, 2);
});

test('wrong server responses and action rejections remain distinguishable', async () => {
  await assert.rejects(
    requestRoom('ABC123', undefined, 'test-token', undefined, async () => new Response('<html>')),
    new RoomRequestError('unavailable'),
  );
  await assert.rejects(
    requestRoom('ABC123', undefined, 'test-token', undefined, async () => Response.json({ error: 'not_found' }, { status: 404 })),
    new RoomRequestError('not_found'),
  );
});
