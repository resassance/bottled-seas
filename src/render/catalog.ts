export const SHIP_CATALOG = [
  { id: 'rowboat', name: 'Морской орешек', rarity: 'Обычный', description: 'Дубовая шлюпка знает каждую отмель у старого причала.', length: 1, accent: '#dca56c' },
  { id: 'launch', name: 'Медный стриж', rarity: 'Обычный', description: 'Почтовый катер с медной трубой и всегда тёплой каютой.', length: 1, accent: '#e79b56' },
  { id: 'schooner', name: 'Мятный прилив', rarity: 'Обычный', description: 'Лёгкая шхуна с косыми парусами легко обходит рифы.', length: 2, accent: '#72bda8' },
  { id: 'brig', name: 'Северный ветер', rarity: 'Редкий', description: 'Алые паруса брига видны издалека даже над тёмной водой.', length: 2, accent: '#e79971' },
  { id: 'frigate', name: 'Чайкин дозор', rarity: 'Редкий', description: 'Стройный фрегат сопровождает торговцев между островами.', length: 3, accent: '#a7c6d6' },
  { id: 'galleon', name: 'Янтарная звезда', rarity: 'Эпический', description: 'Галеон с золотой галереей и вышитой звездой на парусе.', length: 4, accent: '#edbb73' },
  { id: 'moonrunner', name: 'Лунная тропа', rarity: 'Эпический', description: 'Корабль с лиловыми парусами освещает себе путь бирюзовыми фонарями.', length: 3, accent: '#ad9edb' },
  { id: 'sun-crown', name: 'Корона рассвета', rarity: 'Легендарный', description: 'Золочёная каракка из старой карты отмечает путь к острову первого солнца.', length: 4, accent: '#f0cd72' },
  { id: 'reef-skipper', name: 'Рифовая ласточка', rarity: 'Редкий', description: 'Коралловый парус виден издали, а боковой поплавок держит лодку на короткой волне.', length: 2, accent: '#e59478' },
  { id: 'aurora-cutter', name: 'Полярная заря', rarity: 'Легендарный', description: 'На зелёных парусах куттера видны полосы северного сияния. В тумане его ведёт кормовой фонарь.', length: 4, accent: '#76cdb0' },
  { id: 'tea-junk', name: 'Чайная джонка', rarity: 'Редкий', description: 'Джонка с веерными парусами развозит по островам чай. На корме до рассвета горит красный фонарь.', length: 2, accent: '#d9a16a' },
  { id: 'lantern-skiff', name: 'Светлячок', rarity: 'Редкий', description: 'Эта шаланда открывает вечерний парад в бухте. В сумерках её узнают по золотым фонарям и ромбу на парусе.', length: 2, accent: '#e9b65f' },
  { id: 'free-breeze', name: 'Вольный бриз', rarity: 'Редкий', description: 'Узкий шлюп с белыми парусами и бирюзовыми полосами создан для коротких гонок у берега.', length: 2, accent: '#63b6bc' },
  { id: 'lagoon-waltz', name: 'Лагунный вальс', rarity: 'Редкий', description: 'Колёсный пароход выходит из Солнечного дока с первым гудком. Красные лопасти неторопливо гонят воду вдоль светлой каюты.', length: 2, accent: '#cf875a' },
] as const;

export type ShipModel = (typeof SHIP_CATALOG)[number]['id'];
