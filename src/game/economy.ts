import type { ShipModel } from '../render/catalog.ts';

export type BottleRarity = 'Обычный' | 'Редкий' | 'Эпический' | 'Легендарный';
export type BottleEntry = { number: number; ship: ShipModel; refund: number; guaranteed: boolean };
export type Economy = { pearls: number; streak: number; opened: number; history: BottleEntry[] };

export const BOTTLE_PRICE = 100;
export const BOTTLE_GUARANTEE = 5;
export const BOTTLE_ODDS: Record<BottleRarity, number> = {
  Обычный: 55, Редкий: 30, Эпический: 12, Легендарный: 3,
};
export const GUARANTEED_ODDS: Record<BottleRarity, number> = {
  Обычный: 0, Редкий: 65, Эпический: 28, Легендарный: 7,
};
export const BOTTLE_REFUNDS: Record<BottleRarity, number> = {
  Обычный: 20, Редкий: 30, Эпический: 45, Легендарный: 65,
};
export const BOTTLE_POOL: Record<BottleRarity, readonly ShipModel[]> = {
  Обычный: ['rowboat', 'launch', 'schooner'],
  Редкий: ['brig', 'frigate', 'tea-junk', 'reef-skipper'],
  Эпический: ['galleon', 'moonrunner'],
  Легендарный: ['sun-crown', 'aurora-cutter'],
};

const RARITIES = ['Обычный', 'Редкий', 'Эпический', 'Легендарный'] as const;
const HISTORY_LIMIT = 20;
const COUNT_LIMIT = Number.MAX_SAFE_INTEGER;
const rarityByShip = new Map<string, BottleRarity>(RARITIES.flatMap(rarity =>
  BOTTLE_POOL[rarity].map(ship => [ship, rarity]),
));

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
}

function normalizeHistory(value: unknown, opened: number): BottleEntry[] {
  if (!Array.isArray(value)) return [];
  const entries = new Map<number, BottleEntry>();
  for (const item of value) {
    const { number: savedNumber, ship, refund, guaranteed } = record(item);
    const number = count(savedNumber);
    if (!number || number > opened || entries.has(number) || typeof ship !== 'string' || typeof guaranteed !== 'boolean') continue;
    const rarity = rarityByShip.get(ship);
    if (!rarity || (guaranteed && rarity === 'Обычный') || (refund !== 0 && refund !== BOTTLE_REFUNDS[rarity])) continue;
    entries.set(number, { number, ship: ship as ShipModel, refund, guaranteed });
  }
  return [...entries.values()].sort((left, right) => right.number - left.number).slice(0, HISTORY_LIMIT);
}

export function normalizeEconomy(value: unknown): Economy {
  const saved = record(value);
  const opened = count(saved.opened);
  return {
    pearls: count(saved.pearls),
    streak: Math.min(count(saved.streak), opened, BOTTLE_GUARANTEE - 1),
    opened,
    history: normalizeHistory(saved.history, opened),
  };
}

export function creditPearls(economy: Economy, amount: number): Economy {
  const credit = Math.min(count(amount), COUNT_LIMIT - economy.pearls);
  return credit > 0 ? { ...economy, pearls: economy.pearls + credit } : economy;
}

function sample(rng: () => number): number {
  const value = rng();
  return Number.isFinite(value) ? Math.max(0, Math.min(1 - Number.EPSILON, value)) : 0;
}

function rollRarity(roll: number, odds: Record<BottleRarity, number>): BottleRarity {
  let threshold = 0;
  for (const rarity of RARITIES) {
    threshold += odds[rarity];
    if (roll < threshold) return rarity;
  }
  return 'Легендарный';
}

export function drawBottle(economy: Economy, owned: readonly ShipModel[], rng: () => number): { economy: Economy; entry: BottleEntry } | undefined {
  if (economy.pearls < BOTTLE_PRICE || economy.opened >= COUNT_LIMIT) return undefined;
  const guaranteed = economy.streak >= BOTTLE_GUARANTEE - 1;
  const rarity = rollRarity(sample(rng) * 100, guaranteed ? GUARANTEED_ODDS : BOTTLE_ODDS);
  const pool = BOTTLE_POOL[rarity];
  const ship = pool[Math.floor(sample(rng) * pool.length)]!;
  const refund = owned.includes(ship) ? BOTTLE_REFUNDS[rarity] : 0;
  const entry = { number: economy.opened + 1, ship, refund, guaranteed };
  return {
    economy: {
      pearls: economy.pearls - BOTTLE_PRICE + refund,
      streak: rarity === 'Обычный' ? economy.streak + 1 : 0,
      opened: entry.number,
      history: [entry, ...economy.history].slice(0, HISTORY_LIMIT),
    },
    entry,
  };
}
