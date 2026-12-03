import { useEffect, useRef } from 'react';
import { ArrowRight, Crosshair, Grid2X2, MapPin, Shell } from 'lucide-react';
import { CHALLENGES } from '../game/challenges.ts';
import type { ChallengeId, normalizeChallengeProgress } from '../game/challenges.ts';
import './challenges.css';

type Point = readonly [x: number, y: number];

const width = 620;
const height = 260;

function polygon(context: CanvasRenderingContext2D, color: string, points: readonly Point[]) {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(...points[0]);
  for (const point of points.slice(1)) context.lineTo(...point);
  context.closePath();
  context.fill();
}

function paintShoal(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;

  const sky = context.createLinearGradient(0, 0, 0, 98);
  sky.addColorStop(0, '#6ab5d3');
  sky.addColorStop(1, '#d8e6cd');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, 99);
  const sea = context.createLinearGradient(0, 94, 0, height);
  sea.addColorStop(0, '#3d8ca6');
  sea.addColorStop(1, '#75c7b9');
  context.fillStyle = sea;
  context.fillRect(0, 98, width, height - 98);

  context.fillStyle = '#fff0be';
  context.fillRect(486, 28, 28, 28);
  context.fillStyle = '#f9f0d9';
  context.fillRect(99, 38, 72, 5);
  context.fillRect(113, 32, 36, 6);
  context.fillRect(537, 47, 43, 4);

  polygon(context, '#52999b', [[0, 98], [0, 89], [34, 89], [34, 82], [74, 82], [74, 88], [99, 88], [99, 93], [138, 93], [138, 98]]);
  polygon(context, '#e4db9d85', [[0, 159], [66, 160], [122, 176], [169, 209], [215, 228], [237, 260], [0, 260]]);
  for (let index = 0; index < 49; index++) {
    const x = (index * 97 + 19) % width;
    const y = 103 + (index * 29) % 152;
    context.fillStyle = index % 3 ? '#c9efcf70' : '#f3e0a97a';
    context.fillRect(x, y, 10 + (index % 4) * 7, y < 168 ? 1 : 2);
  }

  polygon(context, '#f2d28e', [[0, 158], [60, 160], [120, 180], [146, 209], [182, 227], [203, 260], [0, 260]]);
  polygon(context, '#b9926f', [[0, 123], [39, 123], [39, 145], [77, 145], [77, 163], [107, 163], [107, 191], [45, 204], [0, 195]]);
  polygon(context, '#e5b986', [[0, 116], [30, 116], [41, 123], [41, 141], [67, 141], [78, 147], [78, 161], [96, 161], [108, 167], [106, 178], [0, 192]]);
  polygon(context, '#87a565', [[0, 104], [19, 104], [19, 111], [35, 111], [41, 117], [0, 123]]);
  polygon(context, '#b78c60', [[89, 193], [147, 180], [175, 189], [116, 203]]);
  polygon(context, '#8c6a54', [[116, 203], [175, 189], [175, 194], [116, 209]]);
  context.fillStyle = '#87684e';
  context.fillRect(122, 201, 5, 22);
  context.fillRect(160, 191, 5, 22);

  context.fillStyle = '#c0e3bf';
  context.fillRect(241, 185, 52, 2);
  context.fillRect(250, 191, 35, 1);
  polygon(context, '#a35c51', [[254, 180], [258, 173], [265, 173], [265, 151], [270, 151], [270, 173], [278, 173], [282, 181], [275, 185], [260, 185]]);
  context.fillStyle = '#fbdb9c';
  context.fillRect(261, 175, 13, 3);
  context.fillRect(265, 153, 12, 6);

  context.fillStyle = '#cdeac4';
  context.fillRect(370, 217, 123, 3);
  context.fillRect(397, 225, 103, 2);
  polygon(context, '#4c6368', [[377, 201], [404, 207], [481, 207], [494, 200], [484, 217], [396, 218]]);
  polygon(context, '#b67e57', [[381, 201], [403, 203], [478, 201], [494, 200], [483, 208], [401, 210]]);
  context.fillStyle = '#775a48';
  context.fillRect(435, 143, 4, 61);
  polygon(context, '#fdf0ce', [[433, 142], [434, 197], [400, 196], [411, 180], [414, 171], [426, 155]]);
  polygon(context, '#d7e3c5', [[440, 159], [459, 177], [463, 184], [474, 197], [440, 197]]);
  context.fillStyle = '#be7357';
  context.fillRect(438, 144, 16, 5);
}

function ShoalIllustration() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) paintShoal(canvas.current);
  }, []);

  return <div className="challenge-shoal" aria-hidden="true">
    <canvas width={width} height={height} ref={canvas} />
  </div>;
}

export function Challenges({ progress, onStart }: {
  progress: ReturnType<typeof normalizeChallengeProgress>;
  onStart: (id: ChallengeId) => void;
}) {
  return <section className="challenge-map" aria-labelledby="challenges-title">
    <h1 id="challenges-title">Испытания</h1>
    {CHALLENGES.map((challenge) => {
      const best = progress[challenge.id];
      return <article className="challenge-card" key={challenge.id} aria-labelledby={`challenge-${challenge.id}`}>
        <ShoalIllustration />
        <div className="challenge-details">
          <header>
            <p className="challenge-location"><MapPin size={15} aria-hidden="true" /> {challenge.location}</p>
            <h2 id={`challenge-${challenge.id}`}>{challenge.title}</h2>
            <p className="challenge-description">{challenge.description}</p>
          </header>
          <dl className="challenge-facts">
            <div>
              <Grid2X2 size={17} aria-hidden="true" />
              <dt>Поле</dt><dd>{challenge.size}×{challenge.size}</dd>
            </div>
            <div>
              <Crosshair size={17} aria-hidden="true" />
              <dt>Выстрелов</dt><dd>{challenge.shotLimit}</dd>
            </div>
          </dl>
          <div className="challenge-reward">
            <Shell size={19} aria-hidden="true" />
            {best === undefined ? <p><strong>{challenge.bonus} жемчужин</strong> за первое прохождение</p>
              : <p>Лучший результат <strong>{best} из {challenge.shotLimit}</strong></p>}
          </div>
          <button type="button" className="button primary challenge-start" onClick={() => onStart(challenge.id)}>
            {best === undefined ? 'Начать испытание' : 'Повторить испытание'} <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      </article>;
    })}
  </section>;
}
