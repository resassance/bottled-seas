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

function paintChart(canvas: HTMLCanvasElement) {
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

function RouteChart({ states }: { states: LegState[] }) {
  const chart = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (chart.current) paintChart(chart.current); }, []);

  return <div className="expedition-chart" aria-hidden="true">
    <canvas ref={chart} width={chartWidth} height={chartHeight} />
    {states.map((state, index) => {
      const Icon = state === 'sailed' ? Check : state === 'ahead' ? LockKeyhole : index ? Flag : Anchor;
      return <span key={index} className="expedition-chart-pin" data-position={index} data-state={state}>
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
    <RouteChart states={states} />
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
      {legs.map(({ id: legId, location, title: legTitle, size, first, difficulty }, index) => {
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
          </div>
          <span className="expedition-leg-state">{label}</span>
        </li>;
      })}
    </ol>
  </article>;
}

export function ExpeditionMap({ progress, onDepart, pending }: {
  progress: ExpeditionProgress; onDepart: (id: ExpeditionId) => void; pending: boolean;
}) {
  return <section className="expedition-map" aria-labelledby="expedition-map-title">
    <header className="expedition-map-heading">
      <Compass size={27} strokeWidth={1.25} aria-hidden="true" />
      <h1 id="expedition-map-title">Экспедиции</h1>
    </header>
    {EXPEDITIONS.map((expedition) => <Route key={expedition.id} expedition={expedition}
      progress={progress} onDepart={onDepart} pending={pending} />)}
  </section>;
}
