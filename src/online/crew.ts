import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { CrewCaptain, CrewContacts } from './protocol.ts';
import { validCaptainKey } from './protocol.ts';
import { RoomError } from './rooms.ts';

const MAX_CONTACTS = 64;

function normalizeCode(code: string) {
  if (typeof code !== 'string') return undefined;
  const normalized = code.trim().toUpperCase();
  return /^[A-F0-9]{12}$/.test(normalized) ? normalized : undefined;
}

function sortedPair(first: string, second: string): [string, string] {
  return first < second ? [first, second] : [second, first];
}

export function createCrew(database: DatabaseSync) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS crew_captains (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS crew_contacts (
      first TEXT NOT NULL REFERENCES crew_captains(id),
      second TEXT NOT NULL REFERENCES crew_captains(id),
      requester TEXT NOT NULL,
      accepted INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (first, second),
      CHECK (first < second),
      CHECK (requester IN (first, second)),
      CHECK (accepted IN (0, 1))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS crew_contacts_second ON crew_contacts (second);
  `);

  const readCaptain = database.prepare('SELECT code, name FROM crew_captains WHERE id = ?');
  const readByCode = database.prepare('SELECT id, code, name FROM crew_captains WHERE code = ?');
  const insertCaptain = database.prepare('INSERT INTO crew_captains (id, code, name) VALUES (?, ?, ?) ON CONFLICT DO NOTHING');
  const updateName = database.prepare('UPDATE crew_captains SET name = ? WHERE id = ?');
  const readContacts = database.prepare(`
    SELECT p.code, p.name, c.accepted, c.requester = ? AS outbound
    FROM crew_contacts c
    JOIN crew_captains p ON p.id = CASE WHEN c.first = ? THEN c.second ELSE c.first END
    WHERE c.first = ? OR c.second = ?
    ORDER BY p.name COLLATE NOCASE, p.code
  `);
  const readContact = database.prepare('SELECT requester, accepted FROM crew_contacts WHERE first = ? AND second = ?');
  const insertContact = database.prepare(`
    INSERT INTO crew_contacts (first, second, requester)
    SELECT $first, $second, $requester
    WHERE (SELECT count(*) FROM crew_contacts WHERE first = $first OR second = $first) < $limit
      AND (SELECT count(*) FROM crew_contacts WHERE first = $second OR second = $second) < $limit
    ON CONFLICT (first, second) DO NOTHING
  `);
  const confirmContact = database.prepare(`
    UPDATE crew_contacts SET accepted = 1
    WHERE first = ? AND second = ? AND requester = ?
  `);
  const deleteContact = database.prepare('DELETE FROM crew_contacts WHERE first = ? AND second = ?');

  function profile(captainId: string): CrewCaptain | undefined {
    const row = readCaptain.get(captainId) as CrewCaptain | undefined;
    return row && { code: row.code, name: row.name };
  }

  function lookup(code: string): (CrewCaptain & { id: string }) | undefined {
    const normalized = normalizeCode(code);
    if (normalized) return readByCode.get(normalized) as (CrewCaptain & { id: string }) | undefined;
  }

  function requireProfile(captainId: string) {
    const self = profile(captainId);
    if (!self) throw new RoomError('not_found');
    return self;
  }

  function targetId(captainId: string, code: string): string | undefined {
    if (!normalizeCode(code)) throw new RoomError('bad_request');
    const other = lookup(code);
    if (other?.id === captainId) throw new RoomError('bad_request');
    return other?.id;
  }

  return {
    open(captainId: string): void {
      if (!validCaptainKey(captainId)) throw new RoomError('bad_request');
      while (!profile(captainId)) {
        const code = randomBytes(6).toString('hex').toUpperCase();
        if (insertCaptain.run(captainId, code, 'Капитан ' + code.slice(-4)).changes) return;
      }
    },
    read(captainId: string): CrewContacts {
      const view: CrewContacts = { self: requireProfile(captainId), friends: [], incoming: [], outgoing: [] };
      const contacts = readContacts.all(captainId, captainId, captainId, captainId) as
        Array<CrewCaptain & { accepted: number; outbound: number }>;
      for (const { code, name, accepted, outbound } of contacts) {
        const group = accepted ? view.friends : outbound ? view.outgoing : view.incoming;
        group.push({ code, name });
      }
      return view;
    },
    profile,
    lookup,
    name(captainId: string, name: string): void {
      if (typeof name !== 'string' || /[\p{Cc}\p{Zl}\p{Zp}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u.test(name)) {
        throw new RoomError('bad_request');
      }
      const normalized = name.normalize('NFC').trim();
      if (!normalized.length || normalized.length > 24) throw new RoomError('bad_request');
      if (!updateName.run(normalized, captainId).changes) throw new RoomError('not_found');
    },
    request(captainId: string, code: string): void {
      requireProfile(captainId);
      const target = targetId(captainId, code);
      if (!target) throw new RoomError('not_found');
      const [first, second] = sortedPair(captainId, target);
      if (insertContact.run({ first, second, requester: captainId, limit: MAX_CONTACTS }).changes) return;
      const existing = readContact.get(first, second);
      if (!existing) throw new RoomError('capacity');
      if (!existing.accepted && existing.requester !== captainId) throw new RoomError('conflict');
    },
    accept(captainId: string, code: string): void {
      requireProfile(captainId);
      const target = targetId(captainId, code);
      if (!target) throw new RoomError('not_found');
      if (!confirmContact.run(...sortedPair(captainId, target), target).changes) throw new RoomError('conflict');
    },
    remove(captainId: string, code: string): void {
      requireProfile(captainId);
      const target = targetId(captainId, code);
      if (target) deleteContact.run(...sortedPair(captainId, target));
    },
    friends(a: string, b: string): boolean {
      return readContact.get(...sortedPair(a, b))?.accepted === 1;
    },
  };
}
