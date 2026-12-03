import { useEffect, useRef } from 'react';
import { Anchor, ArrowRight, Check, Compass, Flag, LockKeyhole, Shell } from 'lucide-react';
import { EXPEDITIONS } from '../game/expeditions.ts';
import type { Expedition, ExpeditionId, ExpeditionProgress } from '../game/expeditions.ts';
import './expedition-map.css';

type Point = readonly [number, number];
type BlockColors = readonly [front: string, side: string, top: string];
type LegState = 'sailed' | 'next' | 'ahead';

const chartWidth = 620;
const chartHeight = 292;
const chartStops: Record<ExpeditionId, readonly Point[]> = {
  shoals: [[181, 224], [467, 184]],
  reef: [[133, 225], [321, 196], [495, 169]],
};

function polygon(context: CanvasRenderingContext2D, fill: string, points: readonly Point[]) {
  context.fillStyle = fill;
  context.beginPath();
  context.moveTo(...points[0]);
  for (const point of points.slice(1)) context.lineTo(...point);
  context.closePath();
  context.fill();
}

function block(context: CanvasRenderingContext2D, x: number, ground: number, width: number, depth: number, height: number,
  [front, side, top]: BlockColors) {
  const y = ground - height;
  const tilt = depth / 2;
  polygon(context, top, [[x, y], [x + depth, y - tilt], [x + width + depth, y - tilt], [x + width, y]]);
  polygon(context, side, [[x + width, y], [x + width + depth, y - tilt], [x + width + depth, ground - tilt], [x + width, ground]]);
  context.fillStyle = front;
  context.fillRect(x, y, width, height);
}

function paintLighthouse(context: CanvasRenderingContext2D) {
  const masonry = ['#c7a574', '#927b58', '#edcd99'] as const;
  const stucco = ['#ece4bd', '#aabf9c', '#fff0cc'] as const;
  const tile = ['#b86c58', '#854d53', '#d48465'] as const;
  const shadow = ['#436a65', '#376263', '#517e72'] as const;
  block(context, 514, 191, 53, 25, 12, shadow);
  block(context, 522, 180, 33, 19, 12, masonry);
  block(context, 528, 168, 22, 12, 13, stucco);
  block(context, 528, 155, 22, 12, 12, tile);
  block(context, 528, 143, 22, 12, 13, stucco);
  block(context, 523, 130, 33, 16, 6, masonry);
  block(context, 527, 124, 25, 13, 13, ['#f6ce75', '#b28a56', '#ffdf85']);
  block(context, 524, 111, 31, 16, 5, tile);
  block(context, 530, 106, 20, 10, 5, tile);
  block(context, 537, 101, 8, 7, 5, tile);
  context.fillStyle = '#624953';
  context.fillRect(538, 157, 6, 11);
  context.fillStyle = '#95684d';
  context.fillRect(533, 113, 2, 9);
  context.fillRect(543, 113, 2, 9);
}

function paintShoalsChart(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const sky = context.createLinearGradient(0, 0, 0, 136);
  sky.addColorStop(0, '#87c5d1');
  sky.addColorStop(0.7, '#cbdcc4');
  sky.addColorStop(1, '#f0dcb6');
  context.fillStyle = sky;
  context.fillRect(0, 0, chartWidth, chartHeight);
  const sea = context.createLinearGradient(0, 111, 0, chartHeight);
  sea.addColorStop(0, '#67abb3');
  sea.addColorStop(0.45, '#4a9fa4');
  sea.addColorStop(1, '#387c84');
  context.fillStyle = sea;
  context.fillRect(0, 111, chartWidth, chartHeight - 111);
  context.fillStyle = '#fff0c39d';
  context.fillRect(0, 109, chartWidth, 2);
  context.fillStyle = '#f8e4ac';
  context.fillRect(404, 40, 33, 32);
  context.fillStyle = '#f4eee0a9';
  context.fillRect(70, 49, 73, 4);
  context.fillRect(81, 45, 39, 5);
  context.fillRect(263, 72, 84, 4);
  context.fillRect(276, 67, 43, 5);
  context.fillRect(289, 63, 20, 5);
  context.fillRect(469, 46, 56, 4);
  for (let index = 0; index < 37; index++) {
    const x = (index * 103 + 25) % chartWidth;
    const y = 116 + (index * 31) % 160;
    context.fillStyle = index % 2 ? '#d6eccc76' : '#83c9bd95';
    context.fillRect(x, y, 13 + (index % 5) * 8, y > 185 ? 2 : 1);
  }
  polygon(context, '#d8d7b1a9', [[0, 136], [44, 134], [68, 126], [91, 132], [132, 139], [0, 145]]);
  polygon(context, '#e3ddada0', [[219, 133], [255, 132], [278, 125], [309, 132], [352, 134], [363, 138], [229, 140]]);

  polygon(context, '#81bdab', [[0, 197], [68, 187], [135, 211], [152, 228], [214, 243], [238, 266], [207, 292], [0, 292]]);
  polygon(context, '#d1b085', [[0, 199], [57, 190], [117, 204], [139, 226], [185, 238], [221, 257], [212, 271], [173, 292], [0, 292]]);
  polygon(context, '#ecd5a0', [[0, 196], [48, 187], [116, 202], [137, 220], [183, 235], [213, 252], [193, 271], [145, 283], [0, 285]]);
  polygon(context, '#9ba96c', [[0, 196], [48, 190], [100, 202], [115, 218], [137, 233], [140, 249], [94, 277], [0, 276]]);
  block(context, 17, 238, 15, 8, 9, ['#518067', '#3b695e', '#93a96f']);
  block(context, 30, 226, 16, 8, 14, ['#70935c', '#4d7957', '#a6bb70']);
  block(context, 68, 244, 13, 7, 12, ['#76965e', '#4c7656', '#aebd72']);
  block(context, 102, 256, 16, 8, 4, ['#ba9c74', '#8f8368', '#eed3a1']);
  block(context, 118, 226, 48, 10, 7, ['#9e7858', '#7b6555', '#d9ab7a']);
  block(context, 162, 225, 26, 10, 7, ['#a98260', '#79655a', '#dec08a']);
  context.fillStyle = '#b69166';
  for (let plank = 129; plank < 185; plank += 9) context.fillRect(plank, 218, 1, 6);

  polygon(context, '#79b3a6', [[420, 204], [440, 179], [488, 162], [540, 155], [580, 136], [620, 148], [620, 214], [553, 229], [486, 225]]);
  polygon(context, '#8f9a83', [[439, 196], [453, 178], [487, 167], [537, 158], [581, 138], [620, 147], [620, 207], [549, 221], [483, 216]]);
  polygon(context, '#b4b789', [[441, 190], [465, 172], [515, 162], [540, 155], [586, 137], [620, 147], [620, 193], [585, 199], [515, 206], [482, 204]]);
  block(context, 578, 172, 21, 10, 13, ['#7b9468', '#527c69', '#9abb83']);
  block(context, 480, 195, 17, 10, 11, ['#9e9f7d', '#778b76', '#bfc19b']);
  block(context, 465, 203, 17, 9, 7, ['#a4aa83', '#788b74', '#c4c59c']);
  paintLighthouse(context);

  context.beginPath();
  context.moveTo(181, 224);
  context.bezierCurveTo(246, 247, 304, 235, 333, 211);
  context.bezierCurveTo(357, 192, 410, 181, 467, 184);
  context.lineWidth = 2.5;
  context.strokeStyle = '#f6dfad';
  context.setLineDash([5, 7]);
  context.stroke();
  context.setLineDash([]);
}

function paintReefChart(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const sky = context.createLinearGradient(0, 0, 0, 106);
  sky.addColorStop(0, '#77bde0');
  sky.addColorStop(1, '#e0ead7');
  context.fillStyle = sky;
  context.fillRect(0, 0, chartWidth, 106);
  context.fillStyle = '#fff3bc';
  context.fillRect(465, 21, 34, 34);
  context.fillStyle = '#eff7e2';
  context.fillRect(63, 47, 74, 7);
  context.fillRect(80, 40, 41, 7);
  context.fillRect(92, 35, 18, 5);
  context.fillRect(303, 57, 78, 5);
  context.fillRect(319, 50, 35, 7);

  const sea = context.createLinearGradient(0, 106, 0, chartHeight);
  sea.addColorStop(0, '#357f9d');
  sea.addColorStop(0.48, '#2da9b3');
  sea.addColorStop(1, '#7dcfc0');
  context.fillStyle = sea;
  context.fillRect(0, 106, chartWidth, chartHeight - 106);
  polygon(context, '#6ba8a2', [[0, 107], [0, 93], [30, 93], [30, 88], [46, 88], [46, 97], [67, 97], [67, 103], [96, 103], [96, 107]]);
  polygon(context, '#70b4aa', [[272, 106], [272, 102], [289, 102], [289, 92], [322, 92], [322, 97], [344, 97], [359, 106]]);

  polygon(context, '#64c1b3', [[0, 186], [66, 172], [133, 191], [175, 228], [230, 243], [268, 292], [0, 292]]);
  polygon(context, '#84cabb', [[218, 208], [253, 185], [315, 169], [357, 178], [388, 198], [354, 217], [285, 235]]);
  polygon(context, '#7bcabc', [[388, 165], [433, 140], [483, 122], [552, 121], [620, 139], [620, 234], [573, 235], [510, 213], [452, 203]]);
  for (let index = 0; index < 52; index++) {
    const x = (index * 71 + 17) % chartWidth;
    const y = 111 + (index * 37) % 178;
    context.fillStyle = index % 3 ? '#c4ebce75' : '#8dcbc67c';
    context.fillRect(x, y, 8 + index % 6 * 5, y > 199 ? 2 : 1);
  }

  polygon(context, '#d0ab79', [[0, 192], [58, 185], [106, 200], [130, 227], [174, 247], [210, 292], [0, 292]]);
  polygon(context, '#ffdfa1', [[0, 184], [58, 180], [109, 196], [135, 225], [178, 243], [195, 266], [159, 280], [0, 279]]);
  const basalt = ['#65958a', '#447774', '#8db5a0'] as const;
  const moss = ['#83a765', '#557f67', '#b9c785'] as const;
  const timber = ['#a67353', '#775751', '#d5a377'] as const;
  block(context, -4, 242, 62, 26, 24, basalt);
  block(context, 5, 216, 44, 19, 17, moss);
  block(context, 56, 247, 19, 12, 9, basalt);
  block(context, 85, 227, 47, 11, 6, timber);
  block(context, 103, 224, 8, 4, 9, timber);

  const coral = ['#d47765', '#a8585e', '#f8ad8c'] as const;
  const pink = ['#ab777f', '#845e77', '#e1a6a4'] as const;
  block(context, 231, 206, 58, 17, 9, basalt);
  block(context, 244, 195, 9, 6, 16, coral);
  block(context, 253, 190, 8, 5, 16, coral);
  block(context, 271, 195, 7, 6, 13, pink);
  block(context, 357, 193, 24, 10, 8, basalt);
  block(context, 361, 184, 7, 5, 10, coral);

  polygon(context, '#ceb381', [[422, 172], [460, 145], [519, 130], [579, 132], [620, 143], [620, 218], [571, 216], [517, 193], [455, 192]]);
  polygon(context, '#f8de9c', [[424, 166], [464, 140], [519, 125], [585, 128], [620, 138], [620, 210], [577, 206], [515, 184], [455, 186]]);
  block(context, 560, 171, 50, 20, 14, basalt);
  block(context, 570, 157, 39, 18, 12, moss);
  block(context, 496, 161, 42, 19, 25, ['#e7bc88', '#a68367', '#ffe6aa']);
  block(context, 492, 136, 49, 21, 6, coral);
  block(context, 502, 130, 32, 16, 6, coral);
  block(context, 513, 124, 15, 11, 6, coral);
  context.fillStyle = '#586d68';
  context.fillRect(506, 147, 7, 14);
  context.fillRect(522, 144, 6, 7);
  block(context, 476, 172, 27, 8, 5, timber);

  context.beginPath();
  context.moveTo(...chartStops.reef[0]);
  context.bezierCurveTo(195, 239, 266, 231, ...chartStops.reef[1]);
  context.bezierCurveTo(380, 157, 429, 209, ...chartStops.reef[2]);
  context.lineWidth = 3;
  context.strokeStyle = '#fff3c9';
  context.setLineDash([5, 7]);
  context.stroke();
  context.setLineDash([]);
}

function RouteChart({ route, states }: { route: ExpeditionId; states: LegState[] }) {
  const chart = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (chart.current) (route === 'reef' ? paintReefChart : paintShoalsChart)(chart.current);
  }, [route]);

  return <div className="expedition-chart" aria-hidden="true">
    <canvas ref={chart} width={chartWidth} height={chartHeight} />
    {chartStops[route].map(([x, y], index) => {
      const state = states[index];
      const Icon = state === 'sailed' ? Check : state === 'ahead' ? LockKeyhole : index ? Flag : Anchor;
      return <span key={index} className="expedition-chart-pin" data-position={index} data-state={state}
        style={{ left: `${x / chartWidth * 100}%`, top: `${y / chartHeight * 100}%` }}>
        <Icon size={16} />
      </span>;
    })}
  </div>;
}

function Route({ expedition, progress, onDepart, pending }: {
  expedition: Expedition; progress: ExpeditionProgress; onDepart: (id: ExpeditionId) => void; pending: boolean;
}) {
  const { id, title, description, legs, bonus } = expedition;
  const active = progress.active?.id === id ? progress.active : undefined;
  const completed = progress.completed[id] ?? 0;
  const sailed = active?.leg ?? (completed ? legs.length : 0);
  const states: LegState[] = legs.map((_, index) => index < sailed ? 'sailed' : index === sailed ? 'next' : 'ahead');
  const canDepart = !progress.active || Boolean(active);
  const status = active ? `Пройдено ${sailed} из ${legs.length}` : completed ? 'Маршрут завершён' : null;

  return <article className="expedition-route" aria-labelledby={`expedition-${id}-title`}>
    <header className="expedition-route-heading">
      <h2 id={`expedition-${id}-title`}>{title}</h2>
      <p>{description}</p>
    </header>
    <RouteChart route={id} states={states} />
    <div className="expedition-departure">
      <div className="expedition-departure-facts">
        <p><Shell size={16} aria-hidden="true" /> <strong>+{bonus}</strong> жемчужин за маршрут</p>
        {status && <p className="expedition-progress" role="status">{status}</p>}
      </div>
      <button type="button" className="button primary" disabled={pending || !canDepart} onClick={() => onDepart(id)}>
        {active ? 'Продолжить маршрут' : completed ? 'Отправиться снова' : 'Выйти в экспедицию'}
        <ArrowRight size={17} aria-hidden="true" />
      </button>
      {!canDepart && <p className="expedition-wait">Сначала завершите текущую экспедицию.</p>}
    </div>
    <ol className="expedition-legs" aria-label="Остановки маршрута">
      {legs.map(({ id: legId, location, title: legTitle, size, first, difficulty, turnRule }, index) => {
        const state = states[index];
        const Icon = state === 'sailed' ? Check : state === 'ahead' ? LockKeyhole : index ? Flag : Anchor;
        const label = state === 'sailed' ? 'Пройдено' : state === 'ahead' ? 'После предыдущего боя' : 'Следующий бой';
        return <li key={legId} data-state={state} aria-current={state === 'next' ? 'step' : undefined}>
          <span className="expedition-leg-icon"><Icon size={17} aria-hidden="true" /></span>
          <div className="expedition-leg-copy">
            <p className="expedition-leg-location">{location}</p>
            <h3>{legTitle}</h3>
            <p className="expedition-leg-rule">{size}×{size} · {difficulty === 'relaxed' ? 'Спокойный бой' : 'Тактический бой'}</p>
            <p className="expedition-leg-rule">{first === 'player' ? 'Вы ходите первым.' : 'Соперник ходит первым.'}</p>
            {turnRule === 'alternate' && <p className="expedition-leg-rule">Ход переходит после каждого выстрела.</p>}
          </div>
          <span className="expedition-leg-state">{label}</span>
        </li>;
      })}
    </ol>
  </article>;
}

export function ExpeditionMap({ progress, selected, onSelect, onDepart, pending }: {
  progress: ExpeditionProgress; selected?: ExpeditionId; onSelect: (id: ExpeditionId) => void;
  onDepart: (id: ExpeditionId) => void; pending: boolean;
}) {
  const current = EXPEDITIONS.find(({ id }) => id === (selected ?? progress.active?.id)) ?? EXPEDITIONS[0]!;
  return <section className="expedition-map" aria-labelledby="expedition-map-title">
    <header className="expedition-map-heading">
      <Compass size={27} strokeWidth={1.25} aria-hidden="true" />
      <h1 id="expedition-map-title">Экспедиции</h1>
    </header>
    <div className="expedition-route-picker" role="group" aria-label="Маршруты экспедиций">
      {EXPEDITIONS.map(({ id, title }) => <button key={id} type="button" className="button ghost"
        aria-pressed={id === current.id} disabled={pending} onClick={() => onSelect(id)}>{title}</button>)}
    </div>
    <Route expedition={current} progress={progress} onDepart={onDepart} pending={pending} />
  </section>;
}
