import assert from 'node:assert/strict'
import { test } from 'node:test'
import { botTarget, canPlace, fire, randomFleet, randomFleetFor, shipCells, type Board, type Ship } from './classic.ts'
import { MISSIONS, findMission, missionAvailable, normalizeCampaign, startMission } from './campaign.ts'

const empty = { cleared: [], seen: [], claimed: [] }

function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

test('custom boards enforce the same boundary for placement, shots and bots', () => {
  const mission = findMission('practice')!
  const tooCloseToEdge: Ship = { id: 0, length: 2, start: { row: 4, col: 4 }, orientation: 'horizontal' }
  assert.equal(canPlace([], tooCloseToEdge), true)
  assert.equal(canPlace([], tooCloseToEdge, 5), false)
  const placement: Ship[] = [tooCloseToEdge, { id: 1, length: 1, start: { row: 1, col: 0 }, orientation: 'horizontal' }]
  assert.throws(() => startMission(mission, placement), RangeError)
  const match = startMission(mission, randomFleetFor([2, 1], random(1), 5))
  assert.equal(match.size, 5)
  assert.equal(fire(match, 'player', { row: 5, col: 0 }), match)
  assert.equal(fire(match, 'player', { row: 0, col: 5 }), match)
  assert.equal(fire(match, 'player', { row: 4, col: 4 }).enemy.shots.at(-1)?.result, 'miss')
  assert.deepEqual(botTarget({ ships: [], shots: [] }, 'relaxed', () => 0.999, 5), { row: 4, col: 4 })
})

test('the bot follows a hit at the map edge and stops after the last cell', () => {
  const narrow: Board = { ships: [], shots: [{ cell: { row: 4, col: 4 }, result: 'hit' }] }
  assert.deepEqual(botTarget(narrow, 'tactical', () => 0.999, 5), { row: 4, col: 3 })
  const spent: Board = { ships: [], shots: Array.from({ length: 25 }, (_, index) => ({
    cell: { row: Math.floor(index / 5), col: index % 5 }, result: 'miss',
  })) }
  assert.equal(botTarget(spent, 'tactical', () => 0, 5), null)
})

test('custom fleet generation samples inside the map, while the classic default remains deterministic', () => {
  for (const size of [5, 6, 7]) {
    for (let seed = 0; seed < 12; seed++) {
      const fleet = randomFleetFor([2, 1], random(seed), size)
      for (const cell of fleet.flatMap(shipCells)) {
        assert.ok(cell.row >= 0 && cell.row < size && cell.col >= 0 && cell.col < size)
      }
    }
  }
  assert.throws(() => randomFleetFor([6], random(1), 5), RangeError)
  assert.deepEqual(randomFleet(random(35)), randomFleetFor([4, 3, 3, 2, 2, 2, 1, 1, 1, 1], random(35), 10))
})

test('the missions have distinct maps, legal fleets, dialogue, and the tutorial hits at А2', () => {
  assert.deepEqual(MISSIONS.map(({ id, size, fleet, reward, difficulty }) => [id, size, fleet, reward, difficulty]), [
    ['practice', 5, [2, 1], 'launch', 'relaxed'],
    ['harbor-duel', 6, [3, 2, 1], 'frigate', 'relaxed'],
    ['lighthouse', 7, [3, 2, 2, 1], 'moonrunner', 'tactical'],
  ])
  for (const mission of MISSIONS) {
    const match = startMission(mission, randomFleetFor(mission.fleet, random(10), mission.size))
    assert.equal(match.size, mission.size)
    assert.ok(mission.intro.length > 0 && mission.outro.length > 0)
    assert.equal(match.winner, null)
    assert.deepEqual(match.enemy.ships, mission.enemy)
  }
  assert.equal(findMission('unavailable-island'), undefined)
  const practice = findMission('practice')!
  const practiced = startMission(practice, randomFleetFor(practice.fleet, random(0), practice.size))
  assert.match(practice.tutorialHint ?? '', /А2/)
  assert.equal(fire(practiced, 'player', { row: 0, col: 1 }).enemy.shots[0]?.result, 'hit')
})

test('progress accepts only known IDs and a contiguous trail of cleared missions', () => {
  assert.deepEqual(normalizeCampaign(null), empty)
  assert.deepEqual(normalizeCampaign({ cleared: 'practice', seen: {}, claimed: ['practice'] }), empty)
  assert.deepEqual(normalizeCampaign({
    cleared: ['lighthouse', 'practice', 'practice', 'unknown'],
    seen: ['harbor-duel', 'harbor-duel', 5, 'practice'],
    claimed: ['lighthouse', 'practice', 'practice', 'harbor-duel'],
  }), { cleared: ['practice'], seen: ['practice', 'harbor-duel'], claimed: ['practice'] })
  assert.deepEqual(normalizeCampaign({
    cleared: ['lighthouse', 'harbor-duel', 'practice'], claimed: ['lighthouse', 'harbor-duel'],
  }), { cleared: ['practice', 'harbor-duel', 'lighthouse'], seen: [], claimed: ['harbor-duel', 'lighthouse'] })
})

test('clears unlock the next mission and keep completed chapters playable', () => {
  let progress = normalizeCampaign({})
  assert.equal(missionAvailable(progress, 'practice'), true)
  assert.equal(missionAvailable(progress, 'harbor-duel'), false)
  assert.equal(missionAvailable(progress, 'lighthouse'), false)
  progress = normalizeCampaign({ cleared: ['practice'] })
  assert.equal(missionAvailable(progress, 'practice'), true)
  assert.equal(missionAvailable(progress, 'harbor-duel'), true)
  assert.equal(missionAvailable(progress, 'lighthouse'), false)
  progress = normalizeCampaign({ cleared: ['harbor-duel', 'practice', 'lighthouse'] })
  assert.ok(MISSIONS.every(mission => missionAvailable(progress, mission.id)))
})

test('each mission finishes under shared fire and bot rules', () => {
  for (const mission of MISSIONS) {
    const rng = random(mission.size)
    let match = startMission(mission, randomFleetFor(mission.fleet, rng, mission.size))
    for (let shot = 0; shot < 2 * mission.size ** 2 && !match.winner; shot++) {
      const side = match.turn
      const opponent = side === 'player' ? 'enemy' : 'player'
      const cell = botTarget(match[opponent], mission.difficulty, rng, mission.size)
      assert.ok(cell)
      const updated = fire(match, side, cell)
      assert.notEqual(updated, match)
      match = updated
    }
    assert.ok(match.winner)
  }
})
