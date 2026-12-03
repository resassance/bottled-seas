import type { DatabaseSync } from 'node:sqlite';
import { isExhibitBiome } from '../render/biomes.ts';
import { SHIP_CATALOG } from '../render/catalog.ts';
import type { ShipModel } from '../render/catalog.ts';
import type { CrewShowcase } from './protocol.ts';
import { RoomError } from './rooms.ts';

function isShip(value: unknown): value is ShipModel {
  return SHIP_CATALOG.some(({ id }) => id === value);
}

function parseShowcase(input: unknown): CrewShowcase | null {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== 3) return null;
  const { favorite, ships, biome } = input as Record<string, unknown>;
  if (!isShip(favorite) || !isExhibitBiome(biome) || !Array.isArray(ships) || ships.length > SHIP_CATALOG.length) return null;
  const models: unknown[] = [...ships];
  if (!models.every(isShip) || new Set(models).size !== models.length || !models.includes(favorite)) return null;
  return { favorite, ships: models, biome };
}

export function createShowcases(database: DatabaseSync) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS crew_showcases (
      captain TEXT PRIMARY KEY REFERENCES crew_captains(id),
      snapshot TEXT NOT NULL
    ) STRICT;
  `);

  const select = database.prepare('SELECT snapshot FROM crew_showcases WHERE captain = ?');
  const upsert = database.prepare(`
    INSERT INTO crew_showcases (captain, snapshot) VALUES (?, ?)
    ON CONFLICT (captain) DO UPDATE SET snapshot = excluded.snapshot
  `);
  const remove = database.prepare('DELETE FROM crew_showcases WHERE captain = ?');

  return {
    read(captainId: string): CrewShowcase | null {
      const snapshot = select.get(captainId)?.snapshot;
      return typeof snapshot === 'string' ? parseShowcase(JSON.parse(snapshot)) : null;
    },
    save(captainId: string, input: unknown): CrewShowcase {
      const showcase = parseShowcase(input);
      if (!showcase) throw new RoomError('bad_request');
      upsert.run(captainId, JSON.stringify(showcase));
      return showcase;
    },
    hide(captainId: string): void {
      remove.run(captainId);
    },
  };
}
