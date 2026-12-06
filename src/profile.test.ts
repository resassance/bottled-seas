import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claimAssignmentRewards, claimCampaignReward, decodeProfile, finishCampaignMatch, finishChallenge, finishCollectionEvent, finishExpeditionMatch, finishMatch, finishRivalMatch, markCampaignSeen, openProfileBottle } from './profile-data.ts';
import { beginExpedition, type ExpeditionTicket } from './game/expeditions.ts';

test('a damaged or unsupported save recovers a playable starter profile', () => {
  for (const raw of ['{', '{"version":42}', null]) {
    const profile = decodeProfile(raw);
    assert.deepEqual(profile.unlocked, ['rowboat', 'schooner', 'galleon']);
    assert.equal(profile.matches, 0);
  }
});

test('loading validates personal settings and ignores a favorite ship the player does not own', () => {
  const profile = decodeProfile(JSON.stringify({
    version: 1,
    settings: { quality: 'low', motion: false, effects: 'no' },
    unlocked: ['brig', 'unknown'],
    favorites: ['brig', 'launch', 'brig'],
    matches: 2,
    wins: 9,
  }));
  assert.equal(profile.settings.quality, 'low');
  assert.equal(profile.settings.motion, false);
  assert.equal(profile.settings.effects, true);
  assert.deepEqual(profile.favorites, ['brig']);
  assert.equal(profile.wins, 2);
});

test('a victory awards an unowned ship and the reward persists through serialization', () => {
  const start = decodeProfile(null);
  const won = finishMatch(start, true);
  assert.notEqual(won.unlocked, start.unlocked);
  assert.equal(won.unlocked.length, 4);
  assert.equal(start.unlocked.length, 3);
  assert.equal(won.wins, 1);
  assert.deepEqual(decodeProfile(JSON.stringify(won)), won);
  const lost = finishMatch(won, false);
  assert.equal(lost.matches, 2);
  assert.equal(lost.wins, 1);
  assert.deepEqual(lost.unlocked, won.unlocked);
});

test('existing profiles receive a starter battle fleet with their progress intact', () => {
  const profile = decodeProfile('{"version":1,"matches":7,"wins":3}');
  assert.deepEqual(profile.loadout, { ships: ['rowboat', 'schooner', 'galleon'], equipment: 'none' });
  assert.equal(profile.matches, 7);
  assert.equal(profile.wins, 3);
});

test('the chosen bottle scenery is restored and old or invalid profiles default to the cove', () => {
  assert.equal(decodeProfile(null).biome, 'cove');
  assert.equal(decodeProfile('{"version":1,"biome":"unknown"}').biome, 'cove');
  assert.equal(decodeProfile('{"version":1,"biome":"polar"}').biome, 'polar');
});

test('the saved battle fleet survives reload and excludes unowned ships', () => {
  const loadout = { ships: ['brig', 'launch', 'galleon'], equipment: 'powder' };
  const profile = decodeProfile(JSON.stringify({ version: 1, unlocked: ['brig', 'launch'], loadout }));
  assert.deepEqual(profile.loadout, loadout);
  const unavailable = decodeProfile(JSON.stringify({ version: 1, loadout }));
  assert.deepEqual(unavailable.loadout, { ships: ['rowboat', 'schooner', 'galleon'], equipment: 'none' });
});

test('an existing save starts the chapter with no cleared missions and blocks a direct jump', () => {
  const profile = decodeProfile('{"version":1,"wins":3,"matches":7}');
  assert.deepEqual(profile.campaign, { seen: [], cleared: [], claimed: [] });
  assert.equal(finishCampaignMatch(profile, 'lighthouse', true), profile);
  assert.equal(markCampaignSeen(profile, 'lighthouse'), profile);
  assert.equal(claimCampaignReward(profile, 'practice'), profile);
});

test('a campaign reward requires a win and opening the bottle, and can be claimed once', () => {
  const base = decodeProfile(null);
  const seen = markCampaignSeen(base, 'practice');
  const lost = finishCampaignMatch(seen, 'practice', false);
  assert.equal(markCampaignSeen(seen, 'practice'), seen);
  assert.deepEqual(lost.campaign, { seen: ['practice'], cleared: [], claimed: [] });
  const won = finishCampaignMatch(lost, 'practice', true);
  assert.deepEqual(won.campaign.cleared, ['practice']);
  assert.deepEqual(won.unlocked, base.unlocked);
  const claimed = claimCampaignReward(won, 'practice');
  assert.deepEqual(claimed.unlocked, [...base.unlocked, 'launch']);
  assert.equal(claimCampaignReward(claimed, 'practice'), claimed);
  const replay = finishCampaignMatch(claimed, 'practice', true);
  assert.equal(replay.matches, 3);
  assert.equal(replay.wins, 2);
  assert.deepEqual(replay.campaign, claimed.campaign);
  assert.deepEqual(decodeProfile(JSON.stringify(replay)), replay);
});

test('opening a campaign bottle still records the claim if the exhibit was already owned', () => {
  const owned = finishMatch(decodeProfile(null), true);
  const won = finishCampaignMatch(owned, 'practice', true);
  const claimed = claimCampaignReward(won, 'practice');
  assert.equal(claimed.unlocked, owned.unlocked);
  assert.deepEqual(claimed.campaign.claimed, ['practice']);
});

test('local victories and defeats credit pearls, with a one-time bonus per campaign mission', () => {
  const old = decodeProfile('{"version":1,"matches":7,"wins":3}');
  assert.deepEqual(old.economy, { pearls: 0, streak: 0, opened: 0, history: [] });
  const duel = finishMatch(finishMatch(old, false), true);
  assert.equal(duel.economy.pearls, 70);
  const won = finishCampaignMatch(duel, 'practice', true);
  assert.equal(won.economy.pearls, 170);
  const claimed = claimCampaignReward(won, 'practice');
  assert.equal(claimed.economy.pearls, 170);
  assert.equal(finishCampaignMatch(claimed, 'practice', true).economy.pearls, 220);
  assert.equal(finishCampaignMatch(claimed, 'harbor-duel', true).economy.pearls, 270);
});

test('opening and its exclusive ship survive reload together', () => {
  const base = decodeProfile(null);
  assert.equal(openProfileBottle(base, () => { throw new Error('unaffordable'); }), undefined);
  const ready = finishCampaignMatch(base, 'practice', true);
  const result = openProfileBottle(ready, () => 0.9999)!;
  assert.equal(result.entry.ship, 'aurora-cutter');
  assert.equal(result.entry.refund, 0);
  assert.equal(result.profile.economy.pearls, 0);
  assert.ok(result.profile.unlocked.includes(result.entry.ship));
  assert.deepEqual(decodeProfile(JSON.stringify(result.profile)), result.profile);
});

test('opening a duplicate credits the refund and keeps one exhibit', () => {
  const ready = finishCampaignMatch(decodeProfile(null), 'practice', true);
  const result = openProfileBottle(ready, () => 0)!;
  assert.equal(result.entry.ship, 'rowboat');
  assert.equal(result.entry.refund, 20);
  assert.equal(result.profile.economy.pearls, 20);
  assert.equal(result.profile.unlocked, ready.unlocked);
});

test('completing the reef route after reload pays its bonus once and keeps older voyages', () => {
  const old = decodeProfile(JSON.stringify({ version: 1, expeditions: { serial: 1, completed: { shoals: 1 } } }));
  let profile = { ...old, expeditions: beginExpedition(old.expeditions, 'reef') };
  assert.equal(profile.expeditions.active?.leg, 0);
  assert.equal(beginExpedition(profile.expeditions, 'shoals'), profile.expeditions);
  for (const leg of [0, 1, 2]) {
    const ticket: ExpeditionTicket = profile.expeditions.active!;
    assert.equal(ticket.leg, leg);
    profile = finishExpeditionMatch(profile, ticket, true);
    assert.equal(finishExpeditionMatch(profile, ticket, true), profile);
    profile = decodeProfile(JSON.stringify(profile));
    assert.equal(profile.economy.pearls, leg === 2 ? 300 : (leg + 1) * 50);
  }
  assert.deepEqual(profile.expeditions, { serial: 2, completed: { shoals: 1, reef: 1 } });
});

test('completing the amber route preserves both older routes and pays the final award only once', () => {
  const old = decodeProfile(JSON.stringify({ version: 1, expeditions: { serial: 2, completed: { shoals: 1, reef: 1 } } }));
  let profile = { ...old, expeditions: beginExpedition(old.expeditions, 'amber') };
  for (const leg of [0, 1, 2]) {
    profile = decodeProfile(JSON.stringify(profile));
    const ticket = profile.expeditions.active;
    assert.deepEqual(ticket, { id: 'amber', run: 3, leg, attempt: 1 });
    profile = finishExpeditionMatch(profile, ticket!, true);
    assert.equal(finishExpeditionMatch(profile, ticket!, true), profile);
    assert.equal(profile.economy.pearls, leg === 2 ? 300 : (leg + 1) * 50);
  }
  assert.deepEqual(profile.expeditions, { serial: 3, completed: { shoals: 1, reef: 1, amber: 1 } });
});

test('challenge best scores survive reload and only the first clear pays pearls', () => {
  const old = decodeProfile(JSON.stringify({ version: 1, wins: 2, matches: 3, challenges: { unknown: 4, 'nine-shots': 3 } }));
  assert.deepEqual(old.challenges, {});
  for (const shots of [0, 3, 4.5, 10]) assert.equal(finishChallenge(old, 'nine-shots', shots), old);
  const won = finishChallenge(old, 'nine-shots', 9);
  assert.equal(won.challenges['nine-shots'], 9);
  assert.equal(won.economy.pearls, 80);
  assert.equal(won.matches, 3);
  const restored = decodeProfile(JSON.stringify(won));
  const improved = finishChallenge(restored, 'nine-shots', 4);
  assert.equal(improved.challenges['nine-shots'], 4);
  assert.equal(improved.economy.pearls, 80);
  assert.equal(finishChallenge(improved, 'nine-shots', 8), improved);
});

test('finished duels and scenario victories accrue assignment rewards once across reloads', () => {
  const starter = decodeProfile(null);
  const lost = finishMatch(starter, false);
  assert.equal(lost.assignments.unclaimed, 25);
  assert.equal(lost.economy.pearls, 20);
  const firstWin = finishCampaignMatch(lost, 'practice', true);
  const secondWin = finishCollectionEvent(firstWin, 'white-sails', true);
  const thirdWin = finishMatch(secondWin, true);
  const restored = decodeProfile(JSON.stringify(thirdWin));
  assert.equal(restored.assignments.unclaimed, 100);
  assert.equal(finishMatch(restored, true).assignments.unclaimed, 100);
  const claimed = claimAssignmentRewards(restored);
  assert.equal(claimed.assignments.unclaimed, 0);
  assert.equal(claimed.economy.pearls - restored.economy.pearls, 100);
  assert.equal(claimAssignmentRewards(claimed), claimed);
  assert.equal(finishMatch(claimed, true).assignments.unclaimed, 0);
});

test('expedition rewards follow the saved route, retry and completion only once per attempt', () => {
  const old = decodeProfile('{"version":1,"matches":7,"wins":3}');
  assert.deepEqual(old.expeditions, { serial: 0, completed: {} });
  const ready = { ...old, expeditions: beginExpedition(old.expeditions, 'shoals') };
  const first = ready.expeditions.active!;
  const lost = finishExpeditionMatch(ready, first, false);
  assert.equal(lost.expeditions.active?.leg, 0);
  assert.equal(lost.economy.pearls, 20);
  assert.equal(finishExpeditionMatch(lost, first, true), lost);
  const won = finishExpeditionMatch(lost, lost.expeditions.active!, true);
  assert.equal(won.economy.pearls, 70);
  assert.equal(won.expeditions.active?.leg, 1);
  const restored = decodeProfile(JSON.stringify(won));
  const final = restored.expeditions.active!;
  const finished = finishExpeditionMatch(restored, final, true);
  assert.equal(finished.economy.pearls, 220);
  assert.equal(finished.expeditions.active, undefined);
  assert.equal(finished.expeditions.completed.shoals, 1);
  assert.equal(finished.matches, 10);
  assert.equal(finished.wins, 5);
  assert.deepEqual(finished.unlocked, old.unlocked);
  assert.equal(finishExpeditionMatch(finished, final, true), finished);
  const next = beginExpedition(finished.expeditions, 'shoals');
  assert.ok(next.active!.run > final.run);
  assert.equal(next.active?.leg, 0);
});

test('an event awards its ship only for a victory and preserves it across reloads', () => {
  const old = decodeProfile('{"version":1,"matches":7,"wins":3}');
  assert.deepEqual(old.events, []);
  const lost = finishCollectionEvent(old, 'lantern-festival', false);
  assert.deepEqual(lost.events, []);
  assert.equal(lost.economy.pearls, 20);
  const won = finishCollectionEvent(lost, 'lantern-festival', true);
  assert.deepEqual(won.events, ['lantern-festival']);
  assert.deepEqual(won.unlocked, [...old.unlocked, 'lantern-skiff']);
  assert.equal(won.economy.pearls, 70);
  const restored = decodeProfile(JSON.stringify(won));
  assert.deepEqual(restored, won);
  const replay = finishCollectionEvent(restored, 'lantern-festival', true);
  assert.deepEqual(replay.events, won.events);
  assert.deepEqual(replay.unlocked, won.unlocked);
  assert.equal(replay.economy.pearls, 120);
});

test('saved event completion restores its guaranteed exhibit and ignores unknown events', () => {
  const restored = decodeProfile('{"version":1,"events":["lantern-festival","other","lantern-festival"]}');
  assert.deepEqual(restored.events, ['lantern-festival']);
  assert.equal(restored.unlocked.filter((ship) => ship === 'lantern-skiff').length, 1);
});

test('the regatta prize is earned once and reload restores both event rewards', () => {
  const festival = finishCollectionEvent(decodeProfile(null), 'lantern-festival', true);
  const lost = finishCollectionEvent(festival, 'white-sails', false);
  assert.deepEqual(lost.events, ['lantern-festival']);
  assert.equal(lost.unlocked.includes('free-breeze'), false);
  const won = finishCollectionEvent(lost, 'white-sails', true);
  assert.deepEqual(won.events, ['lantern-festival', 'white-sails']);
  assert.equal(won.unlocked.includes('free-breeze'), true);
  const restored = decodeProfile(JSON.stringify({ ...won, unlocked: [] }));
  assert.equal(restored.unlocked.includes('lantern-skiff'), true);
  assert.equal(restored.unlocked.includes('free-breeze'), true);
  const repeated = finishCollectionEvent(restored, 'white-sails', true);
  assert.equal(repeated.unlocked.filter((ship) => ship === 'free-breeze').length, 1);
  assert.equal(repeated.economy.pearls - restored.economy.pearls, 50);
});

test('the steam parade restores its reward beside older event prizes and grants one copy', () => {
  const old = decodeProfile(JSON.stringify({ version: 1, events: ['lantern-festival', 'white-sails'] }));
  const lost = finishCollectionEvent(old, 'steam-parade', false);
  assert.ok(!lost.unlocked.includes('lagoon-waltz'));
  const won = finishCollectionEvent(lost, 'steam-parade', true);
  assert.deepEqual(won.events, ['lantern-festival', 'white-sails', 'steam-parade']);
  const restored = decodeProfile(JSON.stringify({ ...won, unlocked: [] }));
  for (const prize of ['lantern-skiff', 'free-breeze', 'lagoon-waltz'] as const) {
    assert.ok(restored.unlocked.includes(prize));
  }
  const repeated = finishCollectionEvent(restored, 'steam-parade', true);
  assert.equal(repeated.unlocked.filter(ship => ship === 'lagoon-waltz').length, 1);
  assert.equal(repeated.economy.pearls - restored.economy.pearls, 50);
});

test('captain duels track first victories separately without duplicating bonuses', () => {
  const initial = decodeProfile(null);
  assert.deepEqual(initial.rivals, []);
  const loss = finishRivalMatch(initial, 'blue-fog', false);
  assert.equal(loss.economy.pearls, 20);
  assert.deepEqual(loss.rivals, []);
  const won = finishRivalMatch(loss, 'blue-fog', true);
  assert.deepEqual(won.rivals, ['blue-fog']);
  assert.equal(won.economy.pearls, 170);
  const restored = decodeProfile(JSON.stringify({ ...won, rivals: [...won.rivals, 'missing', 'blue-fog'] }));
  const replay = finishRivalMatch(restored, 'blue-fog', true);
  assert.equal(replay.economy.pearls, 220);
  assert.deepEqual(replay.rivals, ['blue-fog']);
  const remy = finishRivalMatch(replay, 'triple-salvo', true);
  assert.equal(remy.economy.pearls, 370);
  assert.deepEqual(remy.rivals, ['blue-fog', 'triple-salvo']);
});
