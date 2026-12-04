import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assignmentsView, normalizeAssignments, trackAssignments } from './assignments.ts';

test('a loss completes the daily task and only wins count towards the weekly task', () => {
  const now = new Date(2026, 11, 4, 16);
  const empty = normalizeAssignments(undefined);
  const loss = trackAssignments(empty, false, now);
  assert.deepEqual(loss, {
    daily: { period: '2026-12-04', count: 1 }, weekly: { period: '2026-11-30', count: 0 }, unclaimed: 25,
  });
  const win = trackAssignments(loss, true, now);
  const two = trackAssignments(win, true, now);
  const three = trackAssignments(two, true, now);
  assert.deepEqual(assignmentsView(three, now).map(({ id, count, goal, bonus }) => ({ id, count, goal, bonus })), [
    { id: 'daily', count: 1, goal: 1, bonus: 25 },
    { id: 'weekly', count: 3, goal: 3, bonus: 75 },
  ]);
  assert.equal(three.unclaimed, 100);
  assert.equal(trackAssignments(three, true, now), three);
  assert.deepEqual(empty, { unclaimed: 0 });
});

test('local midnight and Monday roll over counts independently without discarding pearls', () => {
  const saturday = new Date(2026, 2, 7, 23, 59);
  const sunday = new Date(2026, 2, 8, 0);
  const monday = new Date(2026, 2, 9, 0);
  const progress = trackAssignments(normalizeAssignments(null), true, saturday);
  assert.deepEqual(assignmentsView(progress, sunday).map(({ count }) => count), [0, 1]);
  const sundayResult = trackAssignments(progress, true, sunday);
  assert.deepEqual(sundayResult, {
    daily: { period: '2026-03-08', count: 1 }, weekly: { period: '2026-03-02', count: 2 }, unclaimed: 50,
  });
  assert.deepEqual(assignmentsView(sundayResult, monday).map(({ count }) => count), [0, 0]);
  const mondayResult = trackAssignments(sundayResult, false, monday);
  assert.deepEqual(mondayResult, {
    daily: { period: '2026-03-09', count: 1 }, weekly: { period: '2026-03-09', count: 0 }, unclaimed: 75,
  });
});

test('replaying an older day cannot reopen its task or complete a future weekly goal', () => {
  const sunday = new Date(2026, 10, 29, 23, 59);
  const monday = new Date(2026, 10, 30, 0, 1);
  const before = trackAssignments(normalizeAssignments(null), true, sunday);
  const after = trackAssignments(before, true, monday);
  const reverted = trackAssignments(after, true, sunday);
  assert.equal(reverted, after);
  assert.equal(trackAssignments(reverted, true, monday).weekly?.count, 2);
});

test('restoring progress accepts feasible local periods and rejects invalid fields', () => {
  const good = {
    daily: { period: '2028-02-29', count: 1 }, weekly: { period: '2028-02-28', count: 2 }, unclaimed: 25,
  };
  assert.deepEqual(normalizeAssignments(good), good);
  assert.deepEqual(normalizeAssignments({
    daily: { period: '2026-02-29', count: 1 }, weekly: { period: '2026-12-01', count: 2 }, unclaimed: -7,
  }), { unclaimed: 0 });
  assert.deepEqual(normalizeAssignments({
    daily: { period: '2026-12-04', count: 2 }, weekly: { period: '2026-11-30', count: 1.5 }, unclaimed: Infinity,
  }), { unclaimed: 0 });
});

test('pending pearls saturate at the safe integer limit', () => {
  const limit = Number.MAX_SAFE_INTEGER;
  const progress = trackAssignments({ unclaimed: limit - 1 }, false, new Date(2026, 11, 4));
  assert.equal(progress.unclaimed, limit);
  assert.equal(progress.daily?.count, 1);
  assert.equal(normalizeAssignments(progress).unclaimed, limit);
});
