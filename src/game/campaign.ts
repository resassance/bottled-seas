import { createFleetMatch, type Difficulty, type Match, type Ship } from './classic.ts'
import type { ShipModel } from '../render/catalog.ts'

export type MissionId = 'practice' | 'harbor-duel' | 'lighthouse'
export type DialogueLine = { speaker: string; text: string }
export type Mission = {
  id: MissionId
  title: string
  location: string
  description: string
  opponent: string
  size: number
  fleet: number[]
  enemy: Ship[]
  difficulty: Difficulty
  reward: ShipModel
  intro: DialogueLine[]
  outro: DialogueLine[]
  tutorialHint?: string
}
export type CampaignProgress = { cleared: MissionId[]; seen: MissionId[]; claimed: MissionId[] }

export const MISSIONS: Mission[] = [
  {
    id: 'practice',
    title: 'Первые координаты',
    location: 'Учебная лагуна',
    description: 'Освойте расстановку и выстрелы в небольшой лагуне.',
    opponent: 'Учебная флотилия Ивы',
    size: 5,
    fleet: [2, 1],
    enemy: [
      { id: 0, length: 2, start: { row: 0, col: 1 }, orientation: 'horizontal' },
      { id: 1, length: 1, start: { row: 3, col: 4 }, orientation: 'horizontal' },
    ],
    difficulty: 'relaxed',
    reward: 'launch',
    tutorialHint: 'Выберите А2 во вражеских водах. При попадании можно выстрелить снова.',
    intro: [
      { speaker: 'Ива', text: 'Тебе досталась старая капитанская мастерская. На полках всего несколько кораблей в бутылках. Если захочешь пополнить коллекцию, начни с нашей лагуны.' },
      { speaker: 'Ива', text: 'Расставь два кораблика в лагуне. Между ними оставь свободные клетки, даже по диагонали.' },
    ],
    outro: [
      { speaker: 'Ива', text: 'Забирай «Медного стрижа». Это первая бутылка из мастерской, которую я собрала сама.' },
      { speaker: 'Ива', text: 'На мысе погас старый маяк. Матвей знает, где искать проход между рифами. Загляни к нему на причал.' },
    ],
  },
  {
    id: 'harbor-duel',
    title: 'Дуэль в гавани',
    location: 'Солнечная гавань',
    description: 'Выиграйте дружескую дуэль с картографом и получите карту прохода.',
    opponent: 'Картограф Матвей',
    size: 6,
    fleet: [3, 2, 1],
    enemy: [
      { id: 0, length: 3, start: { row: 0, col: 1 }, orientation: 'horizontal' },
      { id: 1, length: 2, start: { row: 2, col: 4 }, orientation: 'vertical' },
      { id: 2, length: 1, start: { row: 4, col: 1 }, orientation: 'horizontal' },
    ],
    difficulty: 'relaxed',
    reward: 'frigate',
    intro: [
      { speaker: 'Матвей', text: 'Ива сказала, ты ищешь дорогу к маяку. Моя карта старше этой пристани, но глубины на ней верные.' },
      { speaker: 'Матвей', text: 'Сыграем на трёх кораблях. После дуэли покажу, как миновать отмель у восточного входа.' },
    ],
    outro: [
      { speaker: 'Матвей', text: 'Возьми карту. Держись ближе к белым камням, пока не увидишь ступени маяка.' },
      { speaker: 'Матвей', text: 'И забирай «Чайкин дозор». На настоящем фрегате я нанёс на карту первый риф в этой бухте.' },
    ],
  },
  {
    id: 'lighthouse',
    title: 'Огонь маяка',
    location: 'Мыс Фонарей',
    description: 'Проведите последнюю дуэль и помогите зажечь маяк над бухтой.',
    opponent: 'Смотрительница Мира',
    size: 7,
    fleet: [3, 2, 2, 1],
    enemy: [
      { id: 0, length: 3, start: { row: 1, col: 0 }, orientation: 'vertical' },
      { id: 1, length: 2, start: { row: 0, col: 3 }, orientation: 'horizontal' },
      { id: 2, length: 2, start: { row: 4, col: 4 }, orientation: 'horizontal' },
      { id: 3, length: 1, start: { row: 6, col: 1 }, orientation: 'horizontal' },
    ],
    difficulty: 'tactical',
    reward: 'moonrunner',
    intro: [
      { speaker: 'Мира', text: 'Вот и карта Матвея. С ней я смогу направить новый огонь точно на вход в бухту.' },
      { speaker: 'Мира', text: 'Пока лампа прогревается, сыграем на четырёх кораблях. Если найду палубу, продолжу искать рядом.' },
    ],
    outro: [
      { speaker: 'Мира', text: 'Огонь горит. Теперь рыбаки увидят вход в гавань даже в тумане.' },
      { speaker: 'Мира', text: 'Поставь «Лунную тропу» на полку. Её бирюзовые фонари всегда будут напоминать о нашей бухте.' },
    ],
  },
]

const missionIds = MISSIONS.map(mission => mission.id)

function knownMissions(value: unknown): MissionId[] {
  return Array.isArray(value) ? missionIds.filter(id => value.includes(id)) : []
}

export function normalizeCampaign(value: unknown): CampaignProgress {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const savedClears = knownMissions(source.cleared)
  const firstUncleared = missionIds.findIndex(id => !savedClears.includes(id))
  const cleared = missionIds.slice(0, firstUncleared === -1 ? missionIds.length : firstUncleared)
  return {
    cleared,
    seen: knownMissions(source.seen),
    claimed: knownMissions(source.claimed).filter(id => cleared.includes(id)),
  }
}

export function missionAvailable(progress: CampaignProgress, id: MissionId): boolean {
  const index = missionIds.indexOf(id)
  return index >= 0 && missionIds.slice(0, index).every(required => progress.cleared.includes(required))
}

export function findMission(id: string): Mission | undefined {
  return MISSIONS.find(mission => mission.id === id)
}

export function startMission(mission: Mission, placement: Ship[]): Match {
  return createFleetMatch(placement, mission.fleet, mission.enemy, mission.fleet, mission.size)
}
