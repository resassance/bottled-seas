type AssignmentId = 'daily' | 'weekly';
type AssignmentEntry = { period: string; count: number };
export type AssignmentProgress = Partial<Record<AssignmentId, AssignmentEntry>> & { unclaimed: number };

const assignments = [
  { id: 'daily', title: 'Закончить бой', description: 'Завершите один одиночный бой. Засчитывается любой исход.', goal: 1, bonus: 25 },
  { id: 'weekly', title: 'Три победы', description: 'Победите в трёх одиночных боях.', goal: 3, bonus: 75 },
] as const;

function dateKey(date: Date) {
  return [String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

function periods(now: Date): Record<AssignmentId, string> {
  const monday = new Date(now);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  return { daily: dateKey(now), weekly: dateKey(monday) };
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function nonnegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function normalizeAssignments(value: unknown): AssignmentProgress {
  const saved = record(value);
  const progress: AssignmentProgress = { unclaimed: nonnegativeInteger(saved.unclaimed) ? saved.unclaimed : 0 };
  for (const { id, goal } of assignments) {
    const { period, count } = record(saved[id]);
    if (typeof period !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(period) || !nonnegativeInteger(count) || count > goal) continue;
    const date = new Date(period + 'T12:00:00');
    if (dateKey(date) === period && (id !== 'weekly' || date.getDay() === 1)) progress[id] = { period, count };
  }
  return progress;
}

export function assignmentsView(progress: AssignmentProgress, now = new Date()) {
  const current = periods(now);
  return assignments.map((assignment) => {
    const entry = progress[assignment.id];
    return { ...assignment, count: entry && current[assignment.id] <= entry.period ? entry.count : 0 };
  });
}

export function trackAssignments(progress: AssignmentProgress, won: boolean, now = new Date()): AssignmentProgress {
  if (!Number.isFinite(now.getTime())) return progress;
  const current = periods(now);
  let next = progress;
  for (const { id, goal, bonus } of assignments) {
    const previous = progress[id];
    const period = current[id];
    if (previous && period < previous.period) continue;
    const before = previous?.period === period ? previous.count : 0;
    const count = Math.min(goal, before + Number(id === 'daily' || won));
    if (previous?.period === period && previous.count === count) continue;
    const reward = before < goal && count === goal ? bonus : 0;
    next = {
      ...next, [id]: { period, count },
      unclaimed: next.unclaimed + Math.min(reward, Number.MAX_SAFE_INTEGER - next.unclaimed),
    };
  }
  return next;
}
