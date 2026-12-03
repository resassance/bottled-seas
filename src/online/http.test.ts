import assert from 'node:assert/strict';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { createRoomHandler } from './http.ts';
import type { CrewCommand, CrewResponse, MatchmakingView, RoomSession, RoomView } from './protocol.ts';

type Response = { status: number; headers: Record<string, string>; body: string };

function request(handler: ReturnType<typeof createRoomHandler>, method: string, url: string, body?: string | Buffer[],
  headers: IncomingMessage['headers'] = {}): Promise<Response> {
  const chunks = typeof body === 'string' ? [Buffer.from(body)] : body ?? [];
  const req = Object.assign(Readable.from(chunks), {
    method, url, headers: { host: 'bottled.test', 'content-type': 'application/json', ...headers },
  }) as unknown as IncomingMessage;
  return new Promise((resolve) => {
    const response: Response = { status: 404, headers: {}, body: '' };
    const res = {
      writeHead(status: number, headers: Record<string, string>) {
        response.status = status;
        response.headers = headers;
      },
      end(body: string) {
        response.body = body;
        resolve(response);
      },
    } as unknown as ServerResponse;
    handler(req, res, () => resolve(response));
  });
}

test('HTTP room lifecycle uses a distinct bearer secret for each seat', async () => {
  const handler = createRoomHandler();
  const created = await request(handler, 'POST', '/api/rooms', '{"mode":"classic"}', { origin: 'http://bottled.test' });
  assert.equal(created.status, 201);
  assert.equal(created.headers['cache-control'], 'no-store');
  const host = JSON.parse(created.body) as RoomSession;
  assert.match(host.code, /^[A-Z0-9]{6}$/);

  const joined = await request(handler, 'POST', '/api/rooms/join', JSON.stringify({ code: host.code.toLowerCase() }));
  assert.equal(joined.status, 200);
  const guest = JSON.parse(joined.body) as RoomSession;
  assert.notEqual(host.token, guest.token);
  const roomPath = '/api/rooms/' + host.code;
  const anonymous = await request(handler, 'GET', roomPath);
  assert.equal(anonymous.status, 401);
  const badToken = await request(handler, 'GET', roomPath, undefined, { authorization: 'Bearer wrong' });
  assert.equal(badToken.status, 401);

  const headers = { authorization: 'Bearer ' + host.token };
  const room = await request(handler, 'GET', roomPath, undefined, headers);
  assert.equal(room.status, 200);
  assert.equal((JSON.parse(room.body) as RoomView).peer?.connected, true);
  assert.equal(room.body.includes(host.token), false);
  assert.equal(room.body.includes(guest.token), false);
  const closed = await request(handler, 'POST', roomPath, '{"kind":"leave"}', headers);
  assert.equal(closed.status, 200);
  assert.equal((JSON.parse(closed.body) as RoomView).phase, 'closed');
});

test('preset match reactions stay in the occupied room and are rate limited per seat', async (t) => {
  const handler = createRoomHandler();
  t.after(handler.close);
  const open = await request(handler, 'POST', '/api/rooms', '{"mode":"classic"}');
  const host = JSON.parse(open.body) as RoomSession;
  const join = await request(handler, 'POST', '/api/rooms/join', JSON.stringify({ code: host.code }));
  const guest = JSON.parse(join.body) as RoomSession;
  const path = '/api/rooms/' + host.code;
  const hostAuth = { authorization: 'Bearer ' + host.token };
  const guestAuth = { authorization: 'Bearer ' + guest.token };
  const payload = '{"kind":"reaction","round":1,"reaction":"greeting"}';

  assert.equal((await request(handler, 'POST', path, payload)).status, 401);
  assert.equal((await request(handler, 'POST', path, payload, { ...hostAuth, origin: 'https://elsewhere.test' })).status, 403);
  assert.equal((await request(handler, 'POST', path, '{"kind":"reaction","round":1,"reaction":"custom text"}', hostAuth)).status, 400);
  const sent = await request(handler, 'POST', path, payload, hostAuth);
  assert.equal(sent.status, 200);
  assert.equal(sent.headers['cache-control'], 'no-store');
  const hostView = JSON.parse(sent.body) as RoomView;
  assert.equal(hostView.revision, guest.room.revision);
  assert.equal(hostView.reactions?.self?.kind, 'greeting');
  const seen = JSON.parse((await request(handler, 'GET', path, undefined, guestAuth)).body) as RoomView;
  assert.equal(seen.reactions?.peer?.id, hostView.reactions.self.id);
  assert.equal(seen.reactions?.canSend, true);
  const limited = await request(handler, 'POST', path, payload, hostAuth);
  assert.equal(limited.status, 429);
  assert.deepEqual(JSON.parse(limited.body), { error: 'reaction_cooldown' });
  assert.equal((await request(handler, 'POST', path, payload, guestAuth)).status, 200);
});

test('the captain journal is private and accepts no submitted statistics', async () => {
  const handler = createRoomHandler();
  const path = '/api/captain';
  const secret = 'e'.repeat(64);
  const headers = { authorization: `Bearer ${secret}`, origin: 'http://bottled.test' };
  assert.equal((await request(handler, 'GET', path)).status, 401);
  assert.equal((await request(handler, 'GET', path, undefined, { ...headers, origin: 'https://elsewhere.test' })).status, 403);
  assert.equal((await request(handler, 'POST', path, '{"wins":100}', headers)).status, 405);
  const stats = await request(handler, 'GET', path, undefined, headers);
  assert.equal(stats.status, 200);
  assert.equal(stats.headers['cache-control'], 'no-store');
  assert.deepEqual(JSON.parse(stats.body), { played: 0, wins: 0, losses: 0, points: 0 });
});

test('friends confirm each other and enter an invitation with different room keys', async (t) => {
  const handler = createRoomHandler();
  t.after(handler.close);
  const path = '/api/crew';
  const host = { authorization: 'Bearer ' + 'a'.repeat(64) };
  const guest = { authorization: 'Bearer ' + 'b'.repeat(64) };
  const other = { authorization: 'Bearer ' + 'c'.repeat(64) };
  const post = (headers: typeof host, command: CrewCommand) => request(handler, 'POST', path, JSON.stringify(command), headers);
  const read = (value: Response) => {
    assert.equal(value.status, 200);
    assert.equal(value.headers['cache-control'], 'no-store');
    return JSON.parse(value.body) as CrewResponse;
  };
  assert.equal((await request(handler, 'GET', path)).status, 401);
  assert.equal((await request(handler, 'POST', path, '{"kind":"open"}', { ...host, origin: 'https://elsewhere.test' })).status, 403);
  const hostCode = read(await post(host, { kind: 'open' })).crew.self.code;
  const guestCode = read(await post(guest, { kind: 'open' })).crew.self.code;
  read(await post(other, { kind: 'open' }));
  const invite = { kind: 'invite', mode: 'expanded', code: guestCode } as const;
  assert.ok((await post(host, invite)).status >= 400);
  assert.equal(read(await post(host, { kind: 'request', code: guestCode })).crew.outgoing[0]?.code, guestCode);
  assert.equal(read(await request(handler, 'GET', path, undefined, guest)).crew.incoming[0]?.code, hostCode);
  assert.equal(read(await post(guest, { kind: 'accept', code: hostCode })).crew.friends[0]?.code, hostCode);
  const { id } = read(await post(host, invite)).crew.invites[0]!;
  assert.ok((await post(other, { kind: 'join', id })).status >= 400);
  assert.ok((await post(host, { kind: 'join', id })).status >= 400);
  const guestSession = read(await post(guest, { kind: 'join', id })).session!;
  const hostSession = read(await post(host, { kind: 'join', id })).session!;
  assert.equal(guestSession.code, hostSession.code);
  assert.notEqual(guestSession.token, hostSession.token);
  assert.equal(guestSession.room.mode, 'expanded');
  assert.equal(guestSession.room.matchmaking, undefined);
  assert.equal((await request(handler, 'GET', path, undefined, guest)).body.includes(hostSession.token), false);
  assert.equal(read(await post(host, { kind: 'remove', code: guestCode })).crew.friends.length, 0);
  assert.equal(read(await request(handler, 'GET', path, undefined, guest)).crew.invites.length, 0);
});

test('a published showcase is visible only to confirmed friends and can be hidden', async (t) => {
  const handler = createRoomHandler();
  t.after(handler.close);
  const headers = (digit: string) => ({ authorization: 'Bearer ' + digit.repeat(64) });
  const owner = headers('a');
  const friend = headers('b');
  const stranger = headers('c');
  const postCrew = async (identity: typeof owner, command: CrewCommand) => {
    const response = await request(handler, 'POST', '/api/crew', JSON.stringify(command), identity);
    assert.equal(response.status, 200);
    return JSON.parse(response.body) as CrewResponse;
  };
  const { code, name } = (await postCrew(owner, { kind: 'open' })).crew.self;
  const friendCode = (await postCrew(friend, { kind: 'open' })).crew.self.code;
  const profilePath = '/api/crew/profile/' + code;
  const showcasePath = '/api/crew/showcase';
  const share = (value: unknown) => request(handler, 'POST', showcasePath, JSON.stringify({ showcase: value }), owner);
  const favorite = { favorite: 'schooner', ships: ['schooner', 'rowboat'], biome: 'reef' };

  assert.equal((await request(handler, 'GET', showcasePath)).status, 401);
  assert.deepEqual(JSON.parse((await request(handler, 'GET', showcasePath, undefined, owner)).body), { showcase: null });
  assert.equal((await share({ ...favorite, points: 9000 })).status, 400);
  assert.equal((await share(favorite)).status, 200);
  assert.equal((await request(handler, 'GET', profilePath, undefined, stranger)).status, 404);

  await postCrew(friend, { kind: 'request', code });
  assert.equal((await request(handler, 'GET', profilePath, undefined, friend)).status, 404);
  await postCrew(owner, { kind: 'accept', code: friendCode });
  const visible = await request(handler, 'GET', profilePath, undefined, friend);
  assert.equal(visible.status, 200);
  assert.equal(visible.headers['cache-control'], 'no-store');
  assert.deepEqual(JSON.parse(visible.body), {
    captain: { code, name }, showcase: favorite, stats: { played: 0, wins: 0, losses: 0, points: 0 },
  });
  assert.equal((await request(handler, 'GET', profilePath, undefined, { ...friend, origin: 'https://elsewhere.test' })).status, 403);
  assert.equal((await share(null)).status, 200);
  assert.deepEqual(JSON.parse((await request(handler, 'GET', profilePath, undefined, friend)).body), {
    captain: { code, name }, showcase: null,
  });
  assert.equal((await share(favorite)).status, 200);
  await postCrew(owner, { kind: 'remove', code: friendCode });
  assert.equal((await request(handler, 'GET', profilePath, undefined, friend)).status, 404);
});

test('HTTP rejects cross-origin changes, malformed input and oversized requests', async () => {
  const handler = createRoomHandler();
  const root = '/api/rooms';
  const roomBody = '{"mode":"classic"}';
  const origin = await request(handler, 'POST', root, roomBody, { origin: 'https://elsewhere.test' });
  assert.equal(origin.status, 403);
  assert.equal(origin.headers['access-control-allow-origin'], undefined);
  const method = await request(handler, 'GET', root);
  assert.equal(method.status, 405);
  assert.equal(method.headers.allow, 'POST');
  const malformed = await request(handler, 'POST', root, '{');
  assert.deepEqual(JSON.parse(malformed.body), { error: 'bad_request' });
  const mime = await request(handler, 'POST', root, roomBody, { 'content-type': 'text/plain' });
  assert.equal(mime.status, 415);
  const tooLarge = await request(handler, 'POST', root, undefined, { 'content-length': '20000' });
  assert.equal(tooLarge.status, 413);
  const streamed = await request(handler, 'POST', root, [Buffer.alloc(5000), Buffer.alloc(5000)]);
  assert.equal(streamed.status, 413);
  assert.equal((await request(handler, 'POST', root, '{"mode":0}')).status, 400);
  assert.equal((await request(handler, 'POST', root + '/join', '{"code":"?"}')).status, 400);
  assert.equal((await request(handler, 'GET', '/')).body, '');
});

test('matchmaking issues private room credentials only to the paired ticket holders', async () => {
  const handler = createRoomHandler();
  const path = '/api/matchmaking';
  const body = '{"mode":"classic"}';
  const first = { authorization: 'Bearer ' + 'a'.repeat(64) };
  const second = { authorization: 'Bearer ' + 'b'.repeat(64) };
  const waiting = await request(handler, 'POST', path, body, first);
  assert.equal(waiting.status, 200);
  assert.deepEqual(JSON.parse(waiting.body), { phase: 'waiting' });

  const paired = await request(handler, 'POST', path, body, second);
  const polled = await request(handler, 'POST', path, body, first);
  assert.equal(paired.status, 200);
  assert.equal(polled.status, 200);
  assert.equal(paired.headers['cache-control'], 'no-store');
  const guest = JSON.parse(paired.body) as MatchmakingView;
  const host = JSON.parse(polled.body) as MatchmakingView;
  assert.equal(guest.phase, 'matched');
  assert.equal(host.phase, 'matched');
  assert.equal(guest.session.code, host.session.code);
  assert.notEqual(guest.session.token, host.session.token);
  assert.equal(paired.body.includes(host.session.token), false);
  assert.equal(polled.body.includes(guest.session.token), false);

  const roomPath = '/api/rooms/' + host.session.code;
  const room = await request(handler, 'GET', roomPath, undefined, { authorization: 'Bearer ' + host.session.token });
  assert.equal(room.status, 200);
  assert.equal((JSON.parse(room.body) as RoomView).phase, 'placement');
  assert.equal((await request(handler, 'GET', roomPath, undefined, first)).status, 401);
});

test('matchmaking cancellation prevents a pending ticket from being paired', async () => {
  const handler = createRoomHandler();
  const path = '/api/matchmaking';
  const body = '{"mode":"expanded","decks":7}';
  const first = { authorization: 'Bearer ' + 'a'.repeat(64) };
  const second = { authorization: 'Bearer ' + 'b'.repeat(64) };
  const waiting = await request(handler, 'POST', path, body, first);
  assert.deepEqual(JSON.parse(waiting.body), { phase: 'waiting' });

  const cancelled = await request(handler, 'POST', path + '/cancel', '{}', first);
  assert.equal(cancelled.status, 200);
  assert.deepEqual(JSON.parse(cancelled.body), { phase: 'cancelled' });
  const latePoll = await request(handler, 'POST', path, body, first);
  assert.deepEqual(JSON.parse(latePoll.body), { phase: 'cancelled' });
  const next = await request(handler, 'POST', path, body, second);
  assert.deepEqual(JSON.parse(next.body), { phase: 'waiting' });
});

test('matchmaking endpoints enforce method, origin, bearer ticket and JSON input', async () => {
  const handler = createRoomHandler();
  const path = '/api/matchmaking';
  const body = '{"mode":"classic"}';
  const ticket = { authorization: 'Bearer ' + 'f'.repeat(64) };

  for (const [endpoint, payload] of [[path, body], [path + '/cancel', '{}']]) {
    const method = await request(handler, 'GET', endpoint);
    assert.equal(method.status, 405);
    assert.equal(method.headers.allow, 'POST');
    const origin = await request(handler, 'POST', endpoint, payload, { ...ticket, origin: 'https://elsewhere.test' });
    assert.equal(origin.status, 403);
    assert.equal(origin.headers['access-control-allow-origin'], undefined);
    assert.equal((await request(handler, 'POST', endpoint, payload)).status, 401);
    assert.equal((await request(handler, 'POST', endpoint, payload, { authorization: 'Bearer ' + 'A'.repeat(64) })).status, 401);
    assert.equal((await request(handler, 'POST', endpoint, '{', ticket)).status, 400);
    assert.equal((await request(handler, 'POST', endpoint, payload, { ...ticket, 'content-type': 'text/plain' })).status, 415);
    const oversized = await request(handler, 'POST', endpoint, [Buffer.alloc(5000), Buffer.alloc(5000)], ticket);
    assert.equal(oversized.status, 413);
    assert.equal(oversized.headers.connection, 'close');
  }

  for (const invalid of ['{}', '{"mode":"other"}', '{"mode":"classic","decks":7}',
    '{"mode":"expanded","decks":"7"}', '{"mode":"expanded","decks":7.5}', '{"mode":"expanded","decks":9}']) {
    assert.equal((await request(handler, 'POST', path, invalid, ticket)).status, 400);
  }
  assert.equal((await request(handler, 'POST', path + '/cancel', body, ticket)).status, 400);
  const unknown = await request(handler, 'POST', path + '/unknown', '{}', ticket);
  assert.deepEqual(JSON.parse(unknown.body), { error: 'not_found' });
});
