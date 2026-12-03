import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { validCaptainKey, type CaptainStats } from './protocol.ts';
import { createCrew } from './crew.ts';
import { createShowcases } from './showcases.ts';

function captainId(secret: string) {
  return createHash('sha256').update(secret).digest('hex');
}

export function createCaptains(filename = ':memory:') {
  const database = new DatabaseSync(filename, { enableForeignKeyConstraints: true });
  let crew: ReturnType<typeof createCrew>;
  let showcases: ReturnType<typeof createShowcases>;
  try {
    database.exec(`
      PRAGMA busy_timeout = 1000;
      CREATE TABLE IF NOT EXISTS captain_results (
        id TEXT PRIMARY KEY,
        winner TEXT NOT NULL,
        loser TEXT NOT NULL,
        CHECK (winner <> loser)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS captain_wins ON captain_results (winner);
      CREATE INDEX IF NOT EXISTS captain_losses ON captain_results (loser);
    `);
    crew = createCrew(database);
    showcases = createShowcases(database);
  } catch (error) {
    database.close();
    throw error;
  }

  const readStats = database.prepare(`
    SELECT (SELECT COUNT(*) FROM captain_results WHERE winner = ?) AS wins,
           (SELECT COUNT(*) FROM captain_results WHERE loser = ?) AS losses
  `);
  const insertResult = database.prepare(`
    INSERT INTO captain_results (id, winner, loser) VALUES (?, ?, ?) ON CONFLICT (id) DO NOTHING
  `);
  const findResult = database.prepare('SELECT winner, loser FROM captain_results WHERE id = ?');

  function statistics(id: string): CaptainStats {
    const { wins, losses } = readStats.get(id, id) as { wins: number; losses: number };
    return { played: wins + losses, wins, losses, points: wins * 2 + losses };
  }

  return {
    crew, showcases, statistics,
    read(secret: string): CaptainStats {
      if (!validCaptainKey(secret)) throw new Error('Invalid captain key');
      return statistics(captainId(secret));
    },
    identify(secret: string): string | undefined {
      return validCaptainKey(secret) ? captainId(secret) : undefined;
    },
    record(id: string, winner: string, loser: string): void {
      if (typeof id !== 'string' || id.length < 1 || id.length > 128 || !validCaptainKey(winner) || !validCaptainKey(loser) || winner === loser) {
        throw new Error('Invalid match result');
      }
      if (insertResult.run(id, winner, loser).changes === 1) return;
      const existing = findResult.get(id);
      if (existing?.winner !== winner || existing.loser !== loser) throw new Error('Conflicting match result');
    },
    close: () => database.close(),
  };
}
