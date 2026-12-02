import { findMission, missionAvailable, normalizeCampaign } from './game/campaign.ts';
import type { CampaignProgress, MissionId } from './game/campaign.ts';
import { creditPearls, drawBottle, normalizeEconomy } from './game/economy.ts';
import type { Economy } from './game/economy.ts';
import { normalizeLoadout } from './game/loadout.ts';
import type { FleetLoadout } from './game/loadout.ts';
import { isExhibitBiome } from './render/biomes.ts';
import type { ExhibitBiome } from './render/biomes.ts';
import type { ShipModel } from './render/catalog.ts';
import { SHIP_CATALOG } from './render/catalog.ts';

export const QUALITY = ['auto', 'low', 'medium', 'high'] as const;
export type Quality = typeof QUALITY[number];
export type Settings = { quality: Quality; effects: boolean; motion: boolean; stats: boolean; sound: boolean };
export type Profile = {
  version: 1;
  settings: Settings;
  matches: number;
  wins: number;
  unlocked: ShipModel[];
  favorites: ShipModel[];
  featured: ShipModel;
  biome: ExhibitBiome;
  loadout: FleetLoadout;
  campaign: CampaignProgress;
  economy: Economy;
};

const STARTER: ShipModel[] = ['rowboat', 'schooner', 'galleon'];
export const DUEL_SHIP_REWARDS: readonly ShipModel[] = ['launch', 'brig', 'frigate', 'moonrunner', 'sun-crown'];
const COLLECTIBLES = SHIP_CATALOG.map(({ id }) => id).filter(id => !STARTER.includes(id));
const DEFAULTS: Settings = { quality: 'auto', effects: true, motion: true, stats: false, sound: false };
export const DUEL_PEARLS = { win: 50, loss: 20 } as const;
export const FIRST_MISSION_BONUS = 50;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function count(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function ships(value: unknown, allowed: ShipModel[]) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is ShipModel => allowed.includes(item)))];
}

export function decodeProfile(raw: string | null, reduceMotion = false): Profile {
  const settings = { ...DEFAULTS, motion: !reduceMotion };
  const base: Profile = {
    version: 1, settings, matches: 0, wins: 0, unlocked: [...STARTER], favorites: [], featured: 'galleon', biome: 'cove',
    loadout: normalizeLoadout(null, STARTER),
    campaign: normalizeCampaign(undefined),
    economy: normalizeEconomy(undefined),
  };
  try {
    const value = record(JSON.parse(raw ?? 'null'));
    if (value.version !== 1) return base;
    const saved = record(value.settings);
    if (QUALITY.includes(saved.quality as Quality)) settings.quality = saved.quality as Quality;
    for (const key of ['effects', 'motion', 'stats', 'sound'] as const) {
      const setting = saved[key];
      if (typeof setting === 'boolean') settings[key] = setting;
    }
    const unlocked = [...STARTER, ...ships(value.unlocked, COLLECTIBLES)];
    const campaign = normalizeCampaign(value.campaign);
    for (const id of campaign.claimed) {
      const reward = findMission(id)?.reward;
      if (reward && !unlocked.includes(reward)) unlocked.push(reward);
    }
    const matches = count(value.matches);
    return {
      version: 1, settings, matches, wins: Math.min(matches, count(value.wins)), unlocked,
      favorites: ships(value.favorites, unlocked),
      featured: unlocked.includes(value.featured as ShipModel) ? value.featured as ShipModel : base.featured,
      biome: isExhibitBiome(value.biome) ? value.biome : base.biome,
      loadout: normalizeLoadout(value.loadout, unlocked), campaign,
      economy: normalizeEconomy(value.economy),
    };
  } catch {
    return base;
  }
}

export function finishMatch(profile: Profile, won: boolean): Profile {
  const prize = won ? DUEL_SHIP_REWARDS.find((id) => !profile.unlocked.includes(id)) : undefined;
  return {
    ...profile,
    matches: profile.matches + 1,
    wins: profile.wins + Number(won),
    unlocked: prize ? [...profile.unlocked, prize] : profile.unlocked,
    economy: creditPearls(profile.economy, won ? DUEL_PEARLS.win : DUEL_PEARLS.loss),
  };
}

export function finishCampaignMatch(profile: Profile, id: MissionId, won: boolean): Profile {
  const { campaign } = profile;
  if (!missionAvailable(campaign, id)) return profile;
  const first = won && !campaign.cleared.includes(id);
  const pearls = (won ? DUEL_PEARLS.win : DUEL_PEARLS.loss) + (first ? FIRST_MISSION_BONUS : 0);
  return {
    ...profile,
    matches: profile.matches + 1,
    wins: profile.wins + Number(won),
    campaign: first ? { ...campaign, cleared: [...campaign.cleared, id] } : campaign,
    economy: creditPearls(profile.economy, pearls),
  };
}

export function markCampaignSeen(profile: Profile, id: MissionId): Profile {
  const { campaign } = profile;
  if (campaign.seen.includes(id) || !missionAvailable(campaign, id)) return profile;
  return { ...profile, campaign: { ...campaign, seen: [...campaign.seen, id] } };
}

export function claimCampaignReward(profile: Profile, id: MissionId): Profile {
  const { campaign, unlocked } = profile;
  const mission = findMission(id);
  if (!mission || !campaign.cleared.includes(id) || campaign.claimed.includes(id)) return profile;
  return {
    ...profile,
    campaign: { ...campaign, claimed: [...campaign.claimed, id] },
    unlocked: unlocked.includes(mission.reward) ? unlocked : [...unlocked, mission.reward],
  };
}

export function openProfileBottle(profile: Profile, random: () => number) {
  const result = drawBottle(profile.economy, profile.unlocked, random);
  if (!result) return undefined;
  const { economy, entry } = result;
  const unlocked = profile.unlocked.includes(entry.ship) ? profile.unlocked : [...profile.unlocked, entry.ship];
  return { profile: { ...profile, economy, unlocked }, entry };
}
