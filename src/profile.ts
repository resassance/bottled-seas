import { create } from 'zustand';
import type { MissionId } from './game/campaign.ts';
import type { ChallengeId } from './game/challenges.ts';
import type { CollectionEventId } from './game/collection-events.ts';
import type { BottleEntry } from './game/economy.ts';
import { beginExpedition } from './game/expeditions.ts';
import type { ExpeditionId, ExpeditionTicket } from './game/expeditions.ts';
import { validateLoadout } from './game/loadout.ts';
import type { FleetLoadout } from './game/loadout.ts';
import type { RivalId } from './game/rivals.ts';
import {
  claimAssignmentRewards, claimCampaignReward, decodeProfile, finishCampaignMatch, finishChallenge, finishCollectionEvent, finishExpeditionMatch,
  finishMatch, finishRivalMatch, markCampaignSeen, openProfileBottle,
} from './profile-data.ts';
import type { Profile, Settings } from './profile-data.ts';
import { isExhibitBiome } from './render/biomes.ts';
import type { ExhibitBiome } from './render/biomes.ts';
import type { ShipModel } from './render/catalog.ts';

const KEY = 'bottled-seas.profile';

function prefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function savedProfile() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw === null ? undefined : decodeProfile(raw, prefersReducedMotion());
  } catch {
    return undefined;
  }
}

function persist(profile: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    return false;
  }
  return true;
}

export type BattleReward = {
  ship?: ShipModel;
  pearls: number;
  expedition?: 'advanced' | 'completed' | 'retry' | 'stale';
};

type Store = {
  profile: Profile;
  storageAvailable: boolean;
  setSettings: (settings: Partial<Settings>) => Promise<void>;
  toggleFavorite: (id: ShipModel) => Promise<void>;
  feature: (id: ShipModel) => Promise<void>;
  setBiome: (id: ExhibitBiome) => Promise<void>;
  setLoadout: (loadout: FleetLoadout) => Promise<void>;
  recordMatch: (won: boolean) => Promise<BattleReward>;
  recordRivalMatch: (id: RivalId, won: boolean) => Promise<BattleReward>;
  claimAssignments: () => Promise<number>;
  recordCampaignMatch: (id: MissionId, won: boolean) => Promise<BattleReward>;
  recordCollectionEvent: (id: CollectionEventId, won: boolean) => Promise<BattleReward>;
  recordChallenge: (id: ChallengeId, shots: number) => Promise<BattleReward>;
  departExpedition: (id: ExpeditionId) => Promise<ExpeditionTicket | undefined>;
  recordExpeditionMatch: (ticket: ExpeditionTicket, won: boolean) => Promise<BattleReward>;
  markCampaignSeen: (id: MissionId) => Promise<void>;
  claimCampaignReward: (id: MissionId) => Promise<void>;
  openBottle: () => Promise<BottleEntry | undefined>;
};

export const useProfile = create<Store>()((set, get) => {
  async function transact<T>(apply: (profile: Profile) => { next: Profile; result: T }): Promise<T> {
    function commit() {
      const { profile, storageAvailable } = get();
      const current = (storageAvailable ? savedProfile() : undefined) ?? profile;
      const { next, result } = apply(current);
      if (next !== current) set({ profile: next, storageAvailable: persist(next) });
      else if (current !== profile) set({ profile: current });
      return result;
    }

    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
    let acquired = false;
    if (locks) {
      try {
        return await locks.request(KEY, () => {
          acquired = true;
          return commit();
        });
      } catch (error) {
        if (acquired) throw error;
      }
    }
    return commit();
  }

  function change(apply: (profile: Profile) => Profile) {
    return transact((profile) => ({ next: apply(profile), result: undefined }));
  }

  function award(apply: (profile: Profile) => Profile) {
    return transact((profile) => {
      const next = apply(profile);
      return {
        next,
        result: { ship: next.unlocked[profile.unlocked.length], pearls: next.economy.pearls - profile.economy.pearls },
      };
    });
  }

  return {
    profile: savedProfile() ?? decodeProfile(null, prefersReducedMotion()),
    storageAvailable: true,
    setSettings: (partial) => change((profile) => ({ ...profile, settings: { ...profile.settings, ...partial } })),
    toggleFavorite: (id) => change((profile) => {
      if (!profile.unlocked.includes(id)) return profile;
      const favorites = profile.favorites.includes(id)
        ? profile.favorites.filter((favorite) => favorite !== id)
        : [...profile.favorites, id];
      return { ...profile, favorites };
    }),
    feature: (id) => change((profile) => profile.unlocked.includes(id) ? { ...profile, featured: id } : profile),
    setBiome: (id) => change((profile) => isExhibitBiome(id) && id !== profile.biome ? { ...profile, biome: id } : profile),
    setLoadout: (loadout) => change((profile) => {
      if (validateLoadout(loadout) && loadout.ships.every((id) => profile.unlocked.includes(id))) {
        return { ...profile, loadout: { ...loadout, ships: [...loadout.ships] } };
      }
      return profile;
    }),
    recordMatch: (won) => award((profile) => finishMatch(profile, won)),
    recordRivalMatch: (id, won) => award((profile) => finishRivalMatch(profile, id, won)),
    claimAssignments: () => transact((profile) => {
      const next = claimAssignmentRewards(profile);
      return { next, result: next.economy.pearls - profile.economy.pearls };
    }),
    recordCampaignMatch: (id, won) => award((profile) => finishCampaignMatch(profile, id, won)),
    recordCollectionEvent: (id, won) => award((profile) => finishCollectionEvent(profile, id, won)),
    recordChallenge: (id, shots) => award((profile) => finishChallenge(profile, id, shots)),
    departExpedition: (id) => transact((profile) => {
      const expeditions = beginExpedition(profile.expeditions, id);
      return {
        next: expeditions === profile.expeditions ? profile : { ...profile, expeditions },
        result: expeditions.active?.id === id ? expeditions.active : undefined,
      };
    }),
    recordExpeditionMatch: (ticket, won) => transact<BattleReward>((profile) => {
      const next = finishExpeditionMatch(profile, ticket, won);
      const expedition = next === profile ? 'stale' : !won ? 'retry' : next.expeditions.active ? 'advanced' : 'completed';
      return { next, result: { expedition, pearls: next.economy.pearls - profile.economy.pearls } };
    }),
    markCampaignSeen: (id) => change((profile) => markCampaignSeen(profile, id)),
    claimCampaignReward: (id) => change((profile) => claimCampaignReward(profile, id)),
    openBottle: () => transact((profile) => {
      const draw = openProfileBottle(profile, () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32);
      return { next: draw?.profile ?? profile, result: draw?.entry };
    }),
  };
});

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if ((event.key === KEY || event.key === null) && useProfile.getState().storageAvailable) {
      useProfile.setState({ profile: savedProfile() ?? decodeProfile(null, prefersReducedMotion()) });
    }
  });
}
