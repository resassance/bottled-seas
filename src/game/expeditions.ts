import { createFleetMatch, type Difficulty, type Match, type Ship, type Side } from './classic.ts'

export type ExpeditionId = 'shoals' | 'reef' | 'amber'
export type ExpeditionLegId = 'sandbar' | 'last-light' | 'coral-gate' | 'tidal-step' | 'lagoon-watch'
  | 'palm-pier' | 'amber-strait' | 'island-post'

export type ExpeditionLeg = {
  id: ExpeditionLegId
  title: string
  location: string
  description: string
  opponent: string
  size: number
  fleet: number[]
  enemy: Ship[]
  difficulty: Difficulty
  first: Side
  turnRule?: Match['turnRule']
}

export type Expedition = {
  id: ExpeditionId
  title: string
  description: string
  legs: ExpeditionLeg[]
  bonus: number
}

export type ExpeditionTicket = { id: ExpeditionId; run: number; leg: number; attempt: number }

export type ExpeditionProgress = {
  serial: number
  active?: ExpeditionTicket
  completed: Partial<Record<ExpeditionId, number>>
}

export const EXPEDITIONS: Expedition[] = [
  {
    id: 'shoals',
    title: 'Маяки на отмелях',
    description: 'Доставьте сигнальные флаги на дальний маяк. По пути проверьте, как ваши корабли держатся на мелководье.',
    bonus: 100,
    legs: [
      {
        id: 'sandbar',
        title: 'Проход у косы',
        location: 'Песчаная коса',
        description: 'Лоцман Тая покажет фарватер после дружеской дуэли у песчаной косы.',
        opponent: 'Лоцман Тая',
        size: 5,
        fleet: [2, 1, 1],
        enemy: [
          { id: 0, length: 2, start: { row: 2, col: 1 }, orientation: 'horizontal' },
          { id: 1, length: 1, start: { row: 0, col: 0 }, orientation: 'horizontal' },
          { id: 2, length: 1, start: { row: 4, col: 4 }, orientation: 'horizontal' },
        ],
        difficulty: 'relaxed',
        first: 'player',
      },
      {
        id: 'last-light',
        title: 'Последний огонь',
        location: 'Дальний маяк',
        description: 'У маяка ждёт смотритель Савва. В ответной дуэли его флот ходит первым.',
        opponent: 'Смотритель Савва',
        size: 6,
        fleet: [3, 2, 1],
        enemy: [
          { id: 0, length: 3, start: { row: 1, col: 0 }, orientation: 'vertical' },
          { id: 1, length: 2, start: { row: 1, col: 3 }, orientation: 'horizontal' },
          { id: 2, length: 1, start: { row: 5, col: 3 }, orientation: 'horizontal' },
        ],
        difficulty: 'tactical',
        first: 'enemy',
      },
    ],
  },
  {
    id: 'reef',
    title: 'Коралловый фарватер',
    description: 'Доставьте карту течений к станции за рифом. Три капитана ждут вас у проходов между островами.',
    bonus: 150,
    legs: [
      {
        id: 'coral-gate',
        title: 'Вход в риф',
        location: 'Коралловые ворота',
        description: 'Лоцман Юна ждёт у песчаного причала. После дуэли она отметит вход в пролив на вашей карте.',
        opponent: 'Лоцман Юна',
        size: 6,
        fleet: [3, 2, 1],
        enemy: [
          { id: 0, length: 3, start: { row: 1, col: 2 }, orientation: 'horizontal' },
          { id: 1, length: 2, start: { row: 3, col: 0 }, orientation: 'vertical' },
          { id: 2, length: 1, start: { row: 5, col: 4 }, orientation: 'horizontal' },
        ],
        difficulty: 'relaxed',
        first: 'player',
      },
      {
        id: 'tidal-step',
        title: 'Приливный пролив',
        location: 'Две отмели',
        description: 'На узком проходе штурман Ника предлагает стрелять по очереди. Откройте фарватер, пока держится прилив.',
        opponent: 'Штурман Ника',
        size: 7,
        fleet: [3, 2, 2, 1],
        enemy: [
          { id: 0, length: 3, start: { row: 0, col: 1 }, orientation: 'vertical' },
          { id: 1, length: 2, start: { row: 1, col: 4 }, orientation: 'horizontal' },
          { id: 2, length: 2, start: { row: 5, col: 1 }, orientation: 'horizontal' },
          { id: 3, length: 1, start: { row: 6, col: 6 }, orientation: 'horizontal' },
        ],
        difficulty: 'relaxed',
        first: 'player',
        turnRule: 'alternate',
      },
      {
        id: 'lagoon-watch',
        title: 'Дозор у лагуны',
        location: 'Станция течений',
        description: 'Капитан Марен встречает вас у станции. Пройдите последнюю дуэль и передайте карту. Марен ходит первым.',
        opponent: 'Капитан Марен',
        size: 8,
        fleet: [4, 3, 2, 1],
        enemy: [
          { id: 0, length: 4, start: { row: 1, col: 1 }, orientation: 'horizontal' },
          { id: 1, length: 3, start: { row: 3, col: 6 }, orientation: 'vertical' },
          { id: 2, length: 2, start: { row: 4, col: 2 }, orientation: 'vertical' },
          { id: 3, length: 1, start: { row: 7, col: 4 }, orientation: 'horizontal' },
        ],
        difficulty: 'tactical',
        first: 'enemy',
      },
    ],
  },
  {
    id: 'amber',
    title: 'Янтарные острова',
    description: 'Заберите письма с пальмового причала и доставьте их на островную почту до вечернего прилива.',
    bonus: 150,
    legs: [
      {
        id: 'palm-pier',
        title: 'Пристань под пальмами',
        location: 'Пальмовый остров',
        description: 'Лоцман Мира предложит разминку в бухте, а после дуэли передаст сумку с письмами.',
        opponent: 'Лоцман Мира',
        size: 6,
        fleet: [3, 1, 1, 1],
        enemy: [
          { id: 0, length: 3, start: { row: 1, col: 1 }, orientation: 'horizontal' },
          { id: 1, length: 1, start: { row: 3, col: 4 }, orientation: 'horizontal' },
          { id: 2, length: 1, start: { row: 5, col: 1 }, orientation: 'horizontal' },
          { id: 3, length: 1, start: { row: 0, col: 5 }, orientation: 'horizontal' },
        ],
        difficulty: 'relaxed',
        first: 'player',
      },
      {
        id: 'amber-strait',
        title: 'Янтарный пролив',
        location: 'Две скалы',
        description: 'У скал течение идёт вдоль берега. После дуэли штурман Ян покажет проход к почтовому маяку.',
        opponent: 'Штурман Ян',
        size: 7,
        fleet: [3, 2, 2, 1],
        enemy: [
          { id: 0, length: 3, start: { row: 1, col: 1 }, orientation: 'vertical' },
          { id: 1, length: 2, start: { row: 1, col: 4 }, orientation: 'horizontal' },
          { id: 2, length: 2, start: { row: 5, col: 2 }, orientation: 'horizontal' },
          { id: 3, length: 1, start: { row: 5, col: 5 }, orientation: 'horizontal' },
        ],
        difficulty: 'relaxed',
        first: 'player',
        turnRule: 'after-sink',
      },
      {
        id: 'island-post',
        title: 'Островная почта',
        location: 'Почтовый маяк',
        description: 'У маяка вас встречает капитан Рута. Она стреляет первой, а после дуэли забирает почту.',
        opponent: 'Капитан Рута',
        size: 8,
        fleet: [4, 2, 2, 2],
        enemy: [
          { id: 0, length: 4, start: { row: 1, col: 1 }, orientation: 'horizontal' },
          { id: 1, length: 2, start: { row: 3, col: 6 }, orientation: 'vertical' },
          { id: 2, length: 2, start: { row: 5, col: 1 }, orientation: 'horizontal' },
          { id: 3, length: 2, start: { row: 7, col: 5 }, orientation: 'horizontal' },
        ],
        difficulty: 'tactical',
        first: 'enemy',
      },
    ],
  },
]

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function integer(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

export function findExpedition(id: string): Expedition | undefined {
  return EXPEDITIONS.find(expedition => expedition.id === id)
}

export function normalizeExpeditions(value: unknown): ExpeditionProgress {
  const saved = record(value)
  const serial = integer(saved.serial) ?? 0
  const ticket = record(saved.active)
  const expedition = typeof ticket.id === 'string' ? findExpedition(ticket.id) : undefined
  const leg = integer(ticket.leg)
  const attempt = integer(ticket.attempt)
  const active = expedition && serial > 0 && ticket.run === serial && leg !== undefined && expedition.legs[leg] && attempt
    ? { id: expedition.id, run: serial, leg, attempt } : undefined

  const completed: ExpeditionProgress['completed'] = {}
  const savedCompletions = record(saved.completed)
  let remaining = serial - Number(Boolean(active))
  for (const { id } of EXPEDITIONS) {
    const count = integer(savedCompletions[id])
    if (count && count <= remaining) {
      completed[id] = count
      remaining -= count
    }
  }
  return active ? { serial, active, completed } : { serial, completed }
}

export function beginExpedition(progress: ExpeditionProgress, id: ExpeditionId): ExpeditionProgress {
  const run = progress.serial + 1
  if (progress.active || !findExpedition(id) || !Number.isSafeInteger(run)) return progress
  return { ...progress, serial: run, active: { id, run, leg: 0, attempt: 1 } }
}

export function settleExpedition(progress: ExpeditionProgress, ticket: ExpeditionTicket, won: boolean): {
  progress: ExpeditionProgress; completed: boolean
} | undefined {
  const { active } = progress
  if (!active || active.id !== ticket.id || active.run !== ticket.run || active.leg !== ticket.leg || active.attempt !== ticket.attempt) {
    return undefined
  }
  if (!won) {
    const attempt = active.attempt + 1
    if (!Number.isSafeInteger(attempt)) return undefined
    return { progress: { ...progress, active: { ...active, attempt } }, completed: false }
  }

  const leg = active.leg + 1
  if (findExpedition(active.id)?.legs[leg]) {
    return { progress: { ...progress, active: { ...active, leg, attempt: 1 } }, completed: false }
  }
  const completed = { ...progress.completed, [active.id]: (progress.completed[active.id] ?? 0) + 1 }
  return { progress: { serial: progress.serial, completed }, completed: true }
}

export function startExpeditionBattle(leg: ExpeditionLeg, placement: Ship[]): Match {
  const match = createFleetMatch(placement, leg.fleet, leg.enemy, leg.fleet, leg.size)
  return { ...match, turn: leg.first, ...(leg.turnRule ? { turnRule: leg.turnRule } : {}) }
}
