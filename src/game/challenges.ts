import { createFleetMatch, fire } from './classic.ts';
import type { Cell, Difficulty, Match, Ship, Side } from './classic.ts';

export type ChallengeId = 'nine-shots';
export type Challenge = {
  id: ChallengeId;
  title: string;
  location: string;
  description: string;
  hint: string;
  opponent: string;
  size: number;
  fleet: number[];
  enemy: Ship[];
  difficulty: Difficulty;
  shotLimit: number;
  bonus: number;
};

export const CHALLENGES: Challenge[] = [
  {
    id: 'nine-shots',
    title: 'Девять выстрелов',
    location: 'Тихая гавань',
    description: 'Смотрительница Лина расставила три учебные цели у старого мола. Потопите её флот за девять выстрелов.',
    hint: 'Две палубы стоят вдоль северной кромки в ряду А. Один катер замечен в пятой колонке в рядах Б–В, другой — в первой колонке в рядах Г–Д.',
    opponent: 'Смотрительница Лина',
    size: 5,
    fleet: [2, 1, 1],
    enemy: [
      { id: 0, length: 2, start: { row: 0, col: 1 }, orientation: 'horizontal' },
      { id: 1, length: 1, start: { row: 1, col: 4 }, orientation: 'horizontal' },
      { id: 2, length: 1, start: { row: 4, col: 0 }, orientation: 'horizontal' },
    ],
    difficulty: 'relaxed',
    shotLimit: 9,
    bonus: 80,
  },
];

export function findChallenge(id: string): Challenge | undefined {
  return CHALLENGES.find(challenge => challenge.id === id);
}

export function startChallengeBattle(challenge: Challenge, placement: Ship[]): Match {
  return createFleetMatch(placement, challenge.fleet, challenge.enemy, challenge.fleet, challenge.size);
}

export function fireChallenge(challenge: Challenge, match: Match, side: Side, cell: Cell): Match {
  const next = fire(match, side, cell);
  if (next === match || side !== 'player' || next.winner || next.enemy.shots.length < challenge.shotLimit) return next;
  return { ...next, winner: 'enemy' };
}

export function normalizeChallengeProgress(value: unknown): Partial<Record<ChallengeId, number>> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const saved = value as Record<string, unknown>;
  const progress: Partial<Record<ChallengeId, number>> = {};
  for (const { id, fleet, shotLimit } of CHALLENGES) {
    const score = saved[id];
    const minimum = fleet.reduce((total, decks) => total + decks, 0);
    if (typeof score === 'number' && Number.isSafeInteger(score) && score >= minimum && score <= shotLimit) {
      progress[id] = score;
    }
  }
  return progress;
}
