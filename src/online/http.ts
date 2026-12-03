import { mkdirSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, resolve } from 'node:path';
import type { TLSSocket } from 'node:tls';
import { createCaptains } from './captains.ts';
import { createCrewInvites } from './crew-invites.ts';
import { createMatchmaking } from './matchmaking.ts';
import { roomCode, validCaptainKey, validMatchmakingToken, validRoomCode } from './protocol.ts';
import type { CrewProfile, CrewResponse, MatchmakingPreferences, RoomErrorCode, RoomSession } from './protocol.ts';
import { createRooms, RoomError } from './rooms.ts';

const API = '/api/rooms';
const MATCHMAKING_API = '/api/matchmaking';
const CAPTAIN_API = '/api/captain';
const CREW_API = '/api/crew';
const SHOWCASE_API = CREW_API + '/showcase';
const PROFILE_API = CREW_API + '/profile/';
const MAX_BODY_BYTES = 8 * 1024;

const ERROR_STATUS: Record<RoomErrorCode, number> = {
  bad_request: 400,
  not_found: 404,
  full: 409,
  unauthorized: 401,
  conflict: 409,
  invalid_fleet: 422,
  deck_mismatch: 422,
  peer_offline: 409,
  invalid_action: 422,
  reaction_cooldown: 429,
  capacity: 503,
  unavailable: 503,
};

class BodyError extends Error {
  readonly status: number;

  constructor(status: number) {
    super('Invalid request body');
    this.status = status;
  }
}

function reply(response: ServerResponse, status: number, value: unknown, headers: Record<string, string> = {}) {
  if (response.destroyed || response.writableEnded) return;
  const body = JSON.stringify(value);
  response.writeHead(status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(Buffer.byteLength(body)),
    'x-content-type-options': 'nosniff',
    ...headers,
  });
  response.end(body);
}

function sameOrigin(request: IncomingMessage, publicOrigin?: string): boolean {
  const { origin, host } = request.headers;
  if (!origin) return true;
  const scheme = (request.socket as TLSSocket | undefined)?.encrypted ? 'https' : 'http';
  try {
    return origin === (publicOrigin ?? new URL(`${scheme}://${host}`).origin);
  } catch {
    return false;
  }
}

async function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  if (Number(request.headers['content-length']) > MAX_BODY_BYTES) throw new BodyError(413);
  const contentType = request.headers['content-type']?.split(';', 1)[0]?.trim().toLowerCase();
  if (contentType !== 'application/json') throw new BodyError(415);

  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new BodyError(413);
    chunks.push(buffer);
  }

  const body = Buffer.concat(chunks).toString('utf8');
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    throw new BodyError(400);
  }
  throw new BodyError(400);
}

function matchmakingPreferences(body: Record<string, unknown>): MatchmakingPreferences {
  const keys = Object.keys(body).length;
  if (body.mode === 'classic' && keys === 1) return { mode: 'classic' };
  if (body.mode === 'expanded' && typeof body.decks === 'number' && keys === 2) {
    return { mode: 'expanded', decks: body.decks };
  }
  throw new RoomError('bad_request');
}

export function captainDatabasePath() {
  const name = process.env.BOTTLED_SEAS_DB ?? '.bottled-seas/captains.sqlite';
  if (name === ':memory:') return name;
  const filename = resolve(name);
  mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
  return filename;
}

export function createRoomHandler(options: { publicOrigin?: string; captainDatabase?: string } = {}) {
  const captains = createCaptains(options.captainDatabase);
  const { crew, showcases } = captains;
  const rooms = createRooms({ onResult: (id, winner, loser) => captains.record(id, winner, loser) });
  const matchmaking = createMatchmaking(rooms);
  const invites = createCrewInvites(rooms, (a, b) => crew.friends(a, b));
  const publicOrigin = options.publicOrigin && new URL(options.publicOrigin).origin;

  function crewResponse(captain: string, session?: RoomSession): CrewResponse {
    const contacts = crew.read(captain);
    const invitationList = invites.list(captain).flatMap(({ otherId, ...invite }) => {
      const other = crew.profile(otherId);
      return other ? [{ ...invite, other }] : [];
    });
    return { crew: { ...contacts, invites: invitationList }, session };
  }

  async function handleCrew(request: IncomingMessage, response: ServerResponse, path: string, token?: string) {
    const readProfile = path.startsWith(PROFILE_API);
    if (request.method !== 'GET' && (request.method !== 'POST' || readProfile)) {
      reply(response, 405, { error: 'bad_request' }, { allow: readProfile ? 'GET' : 'GET, POST' });
      return;
    }
    if (!sameOrigin(request, publicOrigin)) {
      reply(response, 403, { error: 'unauthorized' });
      return;
    }
    const captain = token && captains.identify(token);
    if (!captain) {
      reply(response, 401, { error: 'unauthorized' });
      return;
    }
    if (readProfile) {
      const friend = crew.lookup(path.slice(PROFILE_API.length));
      if (!friend || !crew.friends(captain, friend.id)) throw new RoomError('not_found');
      const { id, ...identity } = friend;
      const showcase = showcases.read(id);
      const profile: CrewProfile = { captain: identity, showcase };
      if (showcase) profile.stats = captains.statistics(id);
      reply(response, 200, profile);
      return;
    }
    if (path === SHOWCASE_API) {
      if (request.method === 'GET') {
        reply(response, 200, { showcase: showcases.read(captain) });
        return;
      }
      const body = await readBody(request);
      if (Object.keys(body).length !== 1 || !Object.hasOwn(body, 'showcase')) throw new RoomError('bad_request');
      if (body.showcase === null) {
        showcases.hide(captain);
        reply(response, 200, { showcase: null });
      } else {
        crew.open(captain);
        reply(response, 200, { showcase: showcases.save(captain, body.showcase) });
      }
      return;
    }
    if (request.method === 'GET') {
      reply(response, 200, crewResponse(captain));
      return;
    }

    const input = await readBody(request);
    let session: RoomSession | undefined;
    if (input.kind === 'open') crew.open(captain);
    else if (input.kind === 'name' && typeof input.name === 'string') crew.name(captain, input.name);
    else if (input.kind === 'request' && typeof input.code === 'string') crew.request(captain, input.code);
    else if (input.kind === 'accept' && typeof input.code === 'string') crew.accept(captain, input.code);
    else if (input.kind === 'remove' && typeof input.code === 'string') crew.remove(captain, input.code);
    else if (input.kind === 'invite' && typeof input.code === 'string' && (input.mode === 'classic' || input.mode === 'expanded')) {
      const friend = crew.lookup(input.code);
      if (!friend) throw new RoomError('not_found');
      invites.send(captain, friend.id, input.mode);
    } else if (input.kind === 'join' && typeof input.id === 'string') session = invites.join(captain, input.id);
    else if (input.kind === 'dismiss' && typeof input.id === 'string') invites.dismiss(captain, input.id);
    else throw new RoomError('bad_request');

    reply(response, 200, crewResponse(captain, session));
  }

  async function handle(request: IncomingMessage, response: ServerResponse, path: string) {
    const token = /^Bearer ([a-z\d_-]{1,128})$/i.exec(request.headers.authorization ?? '')?.[1];
    if (path === CREW_API || path === SHOWCASE_API || path.startsWith(PROFILE_API)) return handleCrew(request, response, path, token);
    if (path === CAPTAIN_API) {
      if (request.method !== 'GET') reply(response, 405, { error: 'bad_request' }, { allow: 'GET' });
      else if (!sameOrigin(request, publicOrigin)) reply(response, 403, { error: 'unauthorized' });
      else if (!token || !validCaptainKey(token)) reply(response, 401, { error: 'unauthorized' });
      else reply(response, 200, captains.read(token));
      return;
    }

    const create = path === API;
    const join = path === API + '/join';
    const search = path === MATCHMAKING_API;
    const cancel = path === MATCHMAKING_API + '/cancel';
    const postOnly = create || join || search || cancel;
    const code = path.slice(API.length + 1);
    if (!postOnly && !(path.startsWith(API + '/') && validRoomCode(code))) {
      reply(response, 404, { error: 'not_found' });
      return;
    }

    const { method } = request;
    if (method !== 'POST' && !(method === 'GET' && !postOnly)) {
      reply(response, 405, { error: 'bad_request' }, { allow: postOnly ? 'POST' : 'GET, POST' });
      return;
    }
    if (method === 'POST' && !sameOrigin(request, publicOrigin)) {
      reply(response, 403, { error: 'unauthorized' });
      return;
    }

    if (create || join) {
      const body = await readBody(request);
      if (create && (body.mode === 'classic' || body.mode === 'expanded')) {
        reply(response, 201, rooms.create(body.mode));
      } else if (join && typeof body.code === 'string' && validRoomCode(roomCode(body.code))) {
        reply(response, 200, rooms.join(roomCode(body.code)));
      } else {
        reply(response, 400, { error: 'bad_request' });
      }
      return;
    }

    if (!token || ((search || cancel) && !validMatchmakingToken(token))) {
      reply(response, 401, { error: 'unauthorized' });
      return;
    }
    if (search) {
      const preferences = matchmakingPreferences(await readBody(request));
      const key = request.headers['x-captain-key'];
      const captain = typeof key === 'string' ? captains.identify(key) : undefined;
      if (key !== undefined && !captain) throw new RoomError('unauthorized');
      reply(response, 200, matchmaking.search(token, preferences, captain));
      return;
    }
    if (cancel) {
      const body = await readBody(request);
      if (Object.keys(body).length) throw new RoomError('bad_request');
      matchmaking.cancel(token);
      reply(response, 200, { phase: 'cancelled' });
      return;
    }
    const room = method === 'GET'
      ? rooms.read(code, token)
      : rooms.command(code, token, await readBody(request));
    reply(response, 200, room);
  }

  function middleware(request: IncomingMessage, response: ServerResponse, next: () => void) {
    const path = request.url?.split('?', 1)[0] ?? '';
    if (path !== CREW_API && path !== SHOWCASE_API && !path.startsWith(PROFILE_API) && path !== CAPTAIN_API && path !== API && !path.startsWith(API + '/')
      && path !== MATCHMAKING_API && !path.startsWith(MATCHMAKING_API + '/')) {
      next();
      return;
    }
    void handle(request, response, path).catch((error: unknown) => {
      if (error instanceof RoomError) {
        reply(response, ERROR_STATUS[error.code], { error: error.code });
      } else if (error instanceof BodyError) {
        reply(response, error.status, { error: 'bad_request' }, error.status === 413 ? { connection: 'close' } : undefined);
      } else {
        reply(response, 500, { error: 'unavailable' });
      }
    });
  }

  return Object.assign(middleware, { close: () => captains.close() });
}
