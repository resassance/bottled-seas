import { useEffect, useRef } from 'react';
import { ArrowRight, ArrowRightLeft, Check, Gift, LockKeyhole, MapPin, Telescope } from 'lucide-react';
import { ALTERNATE_TURN_RULE, COLLECTION_EVENTS } from '../game/collection-events.ts';
import type { CollectionEventId } from '../game/collection-events.ts';
import { SHIP_CATALOG } from '../render/catalog.ts';
import type { ShipModel } from '../render/catalog.ts';
import './collection-events.css';

type Point = readonly [x: number, y: number];
type Colors = readonly [top: string, front: string, side: string];

const width = 620;
const height = 284;

function polygon(context: CanvasRenderingContext2D, color: string, points: readonly Point[]) {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(...points[0]);
  for (const point of points.slice(1)) context.lineTo(...point);
  context.closePath();
  context.fill();
}

function block(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, depth: number,
  [top, front, side]: Colors) {
  const tilt = depth / 2;
  polygon(context, top, [[x, y], [x + depth, y - tilt], [x + w + depth, y - tilt], [x + w, y]]);
  context.fillStyle = front;
  context.fillRect(x, y, w, h);
  polygon(context, side, [[x + w, y], [x + w + depth, y - tilt], [x + w + depth, y + h - tilt], [x + w, y + h]]);
}

function lantern(context: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  const glow = context.createRadialGradient(x + 6 * scale, y + 9 * scale, 0, x + 6 * scale, y + 9 * scale, 24 * scale);
  glow.addColorStop(0, '#ffd88888');
  glow.addColorStop(1, '#ffd88800');
  context.fillStyle = glow;
  context.fillRect(x - 18 * scale, y - 15 * scale, 48 * scale, 48 * scale);
  block(context, x, y, 12 * scale, 15 * scale, 3 * scale, ['#edab61', '#ffd88a', '#d27a4e']);
  context.fillStyle = '#8a534b';
  context.fillRect(x, y, 12 * scale, 2 * scale);
  context.fillRect(x, y + 13 * scale, 12 * scale, 2 * scale);
  context.fillRect(x + 5 * scale, y + 2 * scale, scale, 11 * scale);
}

function paintHarbor(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;

  const sky = context.createLinearGradient(0, 0, 0, 129);
  sky.addColorStop(0, '#55466d');
  sky.addColorStop(0.53, '#87617a');
  sky.addColorStop(1, '#e6ac83');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, 129);
  const sea = context.createLinearGradient(0, 114, 0, height);
  sea.addColorStop(0, '#9b858e');
  sea.addColorStop(0.48, '#5c7480');
  sea.addColorStop(1, '#3b5869');
  context.fillStyle = sea;
  context.fillRect(0, 114, width, height - 114);

  context.fillStyle = '#f8dca9';
  context.fillRect(415, 46, 24, 24);
  context.fillStyle = '#e8b79785';
  context.fillRect(92, 68, 59, 3);
  context.fillRect(106, 64, 27, 4);
  context.fillRect(352, 83, 34, 3);
  context.fillRect(462, 73, 51, 3);
  context.fillRect(478, 69, 25, 4);
  const stars: Point[] = [[42, 40], [166, 32], [225, 52], [265, 23], [332, 45], [387, 32], [467, 36], [551, 57], [586, 28]];
  for (const [x, y] of stars) context.fillRect(x, y, 2, 2);

  polygon(context, '#6c617b', [[0, 117], [0, 93], [36, 88], [68, 100], [128, 104], [168, 119]]);
  polygon(context, '#715c70', [[432, 122], [467, 102], [501, 100], [540, 88], [571, 91], [620, 80], [620, 129]]);
  polygon(context, '#485b6f', [[485, 134], [528, 115], [551, 118], [581, 100], [620, 104], [620, 152]]);

  for (let index = 0; index < 43; index++) {
    const x = (index * 91 + 33) % width;
    const y = 119 + (index * 29) % 159;
    context.fillStyle = index % 3 ? '#bdd1c686' : '#f0c69a77';
    context.fillRect(x, y, 8 + index % 6 * 5, y > 198 ? 2 : 1);
  }
  for (let index = 0; index < 16; index++) {
    context.fillStyle = index % 2 ? '#ebbe8880' : '#deb9954d';
    const x = 416 + (index * 13) % 26 - index;
    context.fillRect(x, 119 + index * 5, 10 + index * 2, 2);
  }

  polygon(context, '#647a7f', [[425, 181], [454, 146], [504, 146], [536, 128], [620, 135], [620, 218], [541, 223], [516, 205]]);
  polygon(context, '#8a7c75', [[434, 185], [458, 150], [507, 149], [539, 133], [620, 138], [620, 211], [550, 214], [511, 199]]);
  polygon(context, '#807f71', [[449, 176], [466, 154], [514, 155], [549, 139], [620, 141], [620, 194], [551, 203], [504, 189]]);
  block(context, 493, 138, 40, 24, 12, ['#d5b48b', '#a7887a', '#765b64']);
  block(context, 490, 131, 46, 9, 13, ['#af756f', '#875966', '#694b5c']);
  block(context, 501, 123, 25, 8, 11, ['#c68d76', '#925e68', '#674a54']);
  block(context, 551, 147, 34, 22, 12, ['#bca182', '#a58979', '#766677']);
  block(context, 548, 140, 40, 10, 13, ['#b26567', '#945e69', '#6a5267']);
  block(context, 594, 124, 26, 24, 11, ['#b39d85', '#927c75', '#726573']);
  block(context, 591, 118, 33, 7, 12, ['#ac7070', '#8b5e67', '#714f64']);
  context.fillStyle = '#ffd185';
  for (const [x, y] of [[501, 145], [521, 145], [563, 155], [577, 155], [602, 132]]) context.fillRect(x, y, 5, 7);

  for (let index = 0; index < 10; index++) {
    block(context, 337 + index * 16, 206 + index * 3, 17, 15, 5,
      index % 2 ? ['#b08773', '#70545e', '#584959'] : ['#bf9479', '#7b5860', '#604b5a']);
  }
  for (const [x, y] of [[348, 177], [397, 186], [446, 195], [495, 205]]) {
    context.fillStyle = '#543e50';
    context.fillRect(x, y, 4, 30);
    context.fillRect(x, y, 14, 3);
    lantern(context, x + 7, y + 4, 0.78);
  }

  polygon(context, '#473e53', [[97, 200], [122, 204], [196, 204], [214, 193], [209, 207], [190, 218], [133, 218]]);
  polygon(context, '#ac7773', [[104, 201], [128, 206], [193, 206], [209, 200], [200, 207], [130, 213]]);
  context.fillStyle = '#694f61';
  context.fillRect(161, 156, 4, 49);
  polygon(context, '#efbb98', [[164, 156], [183, 165], [196, 184], [196, 193], [164, 193]]);
  polygon(context, '#c49189', [[167, 166], [187, 178], [193, 189], [167, 189]]);
  polygon(context, '#ba797d', [[153, 171], [154, 190], [124, 190]]);
  lantern(context, 131, 192, 0.62);

  context.beginPath();
  context.moveTo(-9, 10);
  context.quadraticCurveTo(108, 49, 221, -12);
  context.moveTo(489, -10);
  context.quadraticCurveTo(572, 55, 631, 15);
  context.strokeStyle = '#3d354b';
  context.lineWidth = 2;
  context.stroke();
  for (const [x, y] of [[20, 18], [63, 26], [110, 25], [157, 12], [544, 23], [588, 26]]) {
    context.fillStyle = '#51425a';
    context.fillRect(x + 5, y, 2, 8);
    lantern(context, x, y + 8, 1.02);
  }
}

function FestivalHarbor() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) paintHarbor(canvas.current);
  }, []);
  return <div className="collection-event-harbor" aria-hidden="true">
    <canvas width={width} height={height} ref={canvas} />
  </div>;
}

export function CollectionEvents({ completed, onStart, onInspect }: {
  completed: readonly CollectionEventId[];
  onStart: (id: CollectionEventId) => void;
  onInspect: (id: ShipModel) => void;
}) {
  return <section className="collection-events" aria-labelledby="collection-events-title">
    <h1 id="collection-events-title">События</h1>
    {COLLECTION_EVENTS.map((event) => {
      const ship = SHIP_CATALOG.find(({ id }) => id === event.reward);
      const earned = completed.includes(event.id);
      const RewardIcon = earned ? Check : LockKeyhole;
      return <article key={event.id} className="collection-event" aria-labelledby={`event-title-${event.id}`}>
        <FestivalHarbor />
        <div className="collection-event-content">
          <header>
            <p className="collection-event-location"><MapPin size={14} aria-hidden="true" /> {event.location}</p>
            <h2 id={`event-title-${event.id}`}>{event.title}</h2>
            <p className="collection-event-description">{event.description}</p>
          </header>
          <p className="collection-event-match">{event.opponent} · {event.size}×{event.size}</p>
          <div className="collection-event-rule">
            <ArrowRightLeft size={19} aria-hidden="true" />
            <p>{ALTERNATE_TURN_RULE}</p>
          </div>
          <div className="collection-event-actions">
            <button type="button" className="button primary" onClick={() => onStart(event.id)}>
              {earned ? 'Повторить бой' : 'Принять вызов'} <ArrowRight size={16} aria-hidden="true" />
            </button>
            {earned && ship && <button type="button" className="button ghost" onClick={() => onInspect(ship.id)}>
              <Telescope size={17} aria-hidden="true" /> Осмотреть корабль
            </button>}
          </div>
          {ship && <div className="collection-event-reward" data-earned={earned || undefined}>
            <Gift size={21} aria-hidden="true" />
            <div>
              <p>{earned ? 'В коллекции' : 'За первую победу'}</p>
              <h3>{ship.name}</h3>
              <p>{ship.rarity}</p>
            </div>
            <RewardIcon size={17} aria-hidden="true" />
          </div>}
        </div>
      </article>;
    })}
  </section>;
}
