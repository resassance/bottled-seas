import assert from 'node:assert/strict';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { createRoomHandler } from './http.ts';
import type { RoomSession, RoomView } from './protocol.ts';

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
