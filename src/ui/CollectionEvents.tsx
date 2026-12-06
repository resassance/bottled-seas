import { useEffect, useRef } from 'react';
import { ArrowRight, ArrowRightLeft, Check, Gift, LockKeyhole, MapPin, Telescope } from 'lucide-react';
import { COLLECTION_EVENTS, TURN_RULE_TEXT } from '../game/collection-events.ts';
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

function sailingBoat(context: CanvasRenderingContext2D, x: number, y: number, scale: number, hull: string) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  context.fillStyle = '#24667860';
  context.fillRect(-39, 14, 83, 2);
  context.fillRect(-28, 18, 49, 1);
  polygon(context, '#4d565d', [[-43, -2], [-15, 2], [34, 2], [48, -6], [40, 6], [26, 11], [-26, 11], [-37, 5]]);
  polygon(context, hull, [[-41, -2], [-14, 0], [36, 0], [45, -5], [39, 1], [27, 6], [-28, 6]]);
  context.fillStyle = '#a9774e';
  context.fillRect(0, -62, 3, 62);
  polygon(context, '#fff0c8', [[3, -58], [10, -58], [10, -48], [17, -48], [17, -38], [24, -38], [24, -25],
    [31, -25], [31, -12], [4, -12]]);
  polygon(context, '#dbdcc3', [[10, -48], [17, -38], [24, -25], [31, -12], [10, -12]]);
  polygon(context, '#fff9e1', [[-3, -48], [-3, -10], [-32, -10], [-24, -24], [-18, -24], [-18, -34], [-11, -34]]);
  polygon(context, hull, [[3, -62], [17, -60], [11, -55], [3, -56]]);
  context.restore();
}

function paintRegatta(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;

  const sky = context.createLinearGradient(0, 0, 0, 117);
  sky.addColorStop(0, '#73bbce');
  sky.addColorStop(1, '#c6e4d3');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, 117);
  const water = context.createLinearGradient(0, 107, 0, height);
  water.addColorStop(0, '#338da9');
  water.addColorStop(0.56, '#309fac');
  water.addColorStop(1, '#66c3bc');
  context.fillStyle = water;
  context.fillRect(0, 107, width, height - 107);
  context.fillStyle = '#fff0bd';
  context.fillRect(468, 28, 31, 30);
  context.fillStyle = '#eef0d385';
  for (const [x, y, w] of [[61, 38, 82], [72, 33, 44], [187, 59, 70], [209, 54, 29], [529, 68, 61], [545, 62, 33]]) {
    context.fillRect(x, y, w, 4);
  }
  polygon(context, '#83bdad', [[0, 110], [0, 99], [37, 99], [37, 93], [62, 93], [62, 99], [87, 99], [104, 111]]);
  polygon(context, '#85bdb3', [[403, 109], [425, 101], [462, 101], [462, 95], [482, 95], [482, 101], [528, 101], [552, 110]]);
  for (let index = 0; index < 52; index++) {
    const x = (index * 97 + 14) % width;
    const y = 110 + (index * 37) % 171;
    context.fillStyle = index % 3 ? '#92d3c981' : '#e4edd88f';
    context.fillRect(x, y, 11 + index % 8 * 5, y > 188 ? 2 : 1);
  }
  for (let index = 0; index < 9; index++) {
    context.fillStyle = '#f9e8b87c';
    context.fillRect(465 + index % 3 * 5 - index * 2, 112 + index * 7, 23 + index * 3, 2);
  }

  polygon(context, '#86c5ae', [[0, 153], [67, 150], [122, 172], [146, 200], [121, 228], [0, 248]]);
  polygon(context, '#e2bd81', [[0, 147], [57, 146], [111, 162], [131, 187], [120, 214], [68, 221], [0, 240]]);
  const sand = ['#f0d59a', '#c89c71', '#a88069'] as const;
  const stone = ['#ddb985', '#b18668', '#897461'] as const;
  block(context, 0, 166, 60, 40, 19, sand);
  block(context, 0, 145, 37, 26, 15, stone);
  block(context, 69, 191, 30, 16, 8, sand);
  block(context, 22, 194, 23, 17, 10, stone);

  sailingBoat(context, 238, 143, 0.54, '#ac7b6b');
  sailingBoat(context, 408, 163, 0.73, '#599692');
  sailingBoat(context, 311, 226, 1.17, '#be7359');

  polygon(context, '#6eb7a4', [[465, 272], [477, 242], [523, 215], [582, 205], [620, 210], [620, 284], [474, 284]]);
  polygon(context, '#f0cd8b', [[481, 276], [490, 248], [529, 220], [582, 211], [620, 219], [620, 284], [491, 284]]);
  block(context, 532, 236, 50, 39, 20, stone);
  block(context, 554, 219, 39, 25, 19, sand);
  block(context, 508, 256, 40, 20, 16, sand);
  block(context, 495, 267, 19, 10, 12, stone);
  const timber = ['#d6aa74', '#ac805e', '#795d53'] as const;
  block(context, 563, 188, 5, 49, 4, timber);
  polygon(context, '#d77a61', [[568, 184], [592, 190], [568, 198]]);

  context.fillStyle = '#8c7158';
  context.fillRect(39, 102, 3, 47);
  context.beginPath();
  context.moveTo(-5, 89);
  context.quadraticCurveTo(48, 111, 137, 78);
  context.strokeStyle = '#886f55';
  context.lineWidth = 2;
  context.stroke();
  for (const [x, y, color] of [[10, 93, '#d97e63'], [31, 96, '#f1d68e'], [56, 96, '#6ea5a0'],
    [82, 92, '#d97e63'], [107, 87, '#f1d68e']] as const) {
    polygon(context, color, [[x, y], [x + 14, y - 1], [x + 8, y + 12]]);
  }
}

function paddleSteamer(context: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  context.fillStyle = '#226a7b65';
  context.fillRect(-62, 20, 132, 3);
  context.fillRect(-43, 25, 86, 2);
  polygon(context, '#264a53', [[-65, -2], [-48, -7], [46, -7], [70, -13], [61, 2], [42, 15], [-46, 15], [-59, 7]]);
  polygon(context, '#3a7375', [[-65, -2], [-47, 1], [43, 1], [70, -13], [60, 0], [40, 7], [-48, 7]]);
  polygon(context, '#ebc389', [[-65, -2], [-46, -10], [44, -10], [70, -13], [51, -3], [-47, 1]]);
  block(context, -37, -36, 64, 25, 11, ['#fff0c1', '#f0d69e', '#bb9e78']);
  block(context, -41, -40, 71, 5, 13, ['#b6cbbb', '#57797a', '#47696d']);
  context.fillStyle = '#43666a';
  for (const offset of [-28, -12, 4, 20]) context.fillRect(offset, -30, 8, 11);
  block(context, 8, -66, 13, 25, 6, ['#e7b677', '#b27853', '#89563d']);
  block(context, 6, -68, 17, 5, 7, ['#e9c588', '#8d5d42', '#744534']);
  context.fillStyle = '#eee8cebc';
  context.fillRect(14, -80, 15, 6);
  context.fillRect(5, -87, 18, 7);
  context.fillRect(-9, -95, 16, 7);
  context.fillRect(-18, -102, 12, 7);

  polygon(context, '#a85447', [[-14, -12], [13, -12], [13, -7], [20, -7], [20, 9], [15, 9], [15, 15],
    [-16, 15], [-16, 10], [-21, 10], [-21, -7], [-14, -7]]);
  context.fillStyle = '#673f41';
  context.fillRect(-12, -7, 23, 17);
  context.fillStyle = '#d18b60';
  context.fillRect(-3, -10, 6, 23);
  context.fillRect(-18, -1, 36, 5);
  context.fillStyle = '#f3b982';
  context.fillRect(-4, -2, 8, 7);
  context.restore();
}

function paintSteamParade(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const sky = context.createLinearGradient(0, 0, 0, 124);
  sky.addColorStop(0, '#52a8d5');
  sky.addColorStop(1, '#bce4da');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, 124);
  context.fillStyle = '#fff1b4';
  context.fillRect(485, 24, 32, 32);
  block(context, 67, 47, 83, 10, 12, ['#fff5d8', '#e6f3e4', '#adcfd5']);
  block(context, 82, 37, 43, 11, 11, ['#fffce7', '#eef4de', '#c3dad8']);
  block(context, 301, 52, 73, 7, 9, ['#fff6de', '#e8f4e5', '#b9d9dc']);

  const sea = context.createLinearGradient(0, 114, 0, height);
  sea.addColorStop(0, '#397e9c');
  sea.addColorStop(0.52, '#2d98a9');
  sea.addColorStop(1, '#7bd0bc');
  context.fillStyle = sea;
  context.fillRect(0, 114, width, height - 114);
  polygon(context, '#729f95', [[0, 114], [0, 92], [26, 92], [26, 87], [56, 87], [80, 98], [119, 100], [159, 114]]);
  polygon(context, '#8bb5a5', [[320, 114], [359, 104], [392, 103], [421, 91], [449, 95], [473, 104], [498, 114]]);
  polygon(context, '#81c5b7', [[0, 205], [58, 199], [110, 210], [165, 241], [191, 284], [0, 284]]);
  polygon(context, '#9bd2b5', [[416, 178], [452, 153], [505, 143], [565, 142], [620, 151], [620, 284], [572, 274], [525, 229]]);
  for (let index = 0; index < 42; index++) {
    const x = (index * 103 + 23) % width;
    const y = 119 + (index * 31) % 160;
    context.fillStyle = x > 435 && x < 530 ? '#fce6a38c' : '#caf3db74';
    context.fillRect(x, y, 14 + (index % 6) * 6, y > 193 ? 2 : 1);
  }

  const sand = ['#f8d79c', '#d7ad7d', '#b38c69'] as const;
  const rock = ['#aab098', '#868f80', '#687c72'] as const;
  const wood = ['#d9ae76', '#aa7c58', '#81654f'] as const;
  polygon(context, '#f6d29b', [[0, 217], [57, 209], [101, 222], [140, 247], [170, 284], [0, 284]]);
  block(context, 18, 207, 45, 30, 21, rock);
  block(context, 27, 194, 37, 19, 16, ['#b6c97f', '#7f9b69', '#608775']);
  block(context, 58, 236, 18, 19, 13, sand);
  block(context, 82, 246, 19, 15, 9, rock);

  polygon(context, '#f3d69d', [[437, 169], [480, 148], [546, 136], [620, 141], [620, 284], [584, 268], [531, 222]]);
  block(context, 507, 149, 64, 26, 15, ['#f4e5b8', '#e0c695', '#bfa278']);
  block(context, 503, 141, 73, 11, 18, ['#d38b68', '#b16552', '#915348']);
  block(context, 521, 133, 44, 8, 12, ['#e5976e', '#c27659', '#9b5c4d']);
  context.fillStyle = '#657c73';
  for (const x of [516, 537, 558]) context.fillRect(x, 156, 8, 13);
  block(context, 453, 185, 75, 13, 20, wood);
  block(context, 450, 192, 8, 19, 5, wood);
  block(context, 491, 188, 8, 17, 5, wood);
  block(context, 580, 168, 38, 27, 23, ['#b5c989', '#809d6c', '#638778']);
  context.fillStyle = '#80644e';
  context.fillRect(487, 118, 3, 63);
  polygon(context, '#cd765d', [[490, 118], [518, 122], [490, 130]]);

  paddleSteamer(context, 358, 157, 0.52);
  paddleSteamer(context, 224, 210, 1.12);
}

const harborPainters: Record<CollectionEventId, (canvas: HTMLCanvasElement) => void> = {
  'lantern-festival': paintHarbor,
  'white-sails': paintRegatta,
  'steam-parade': paintSteamParade,
};

function EventHarbor({ event }: { event: CollectionEventId }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) harborPainters[event](canvas.current);
  }, [event]);
  return <div className="collection-event-harbor" data-event={event} aria-hidden="true">
    <canvas width={width} height={height} ref={canvas} />
  </div>;
}

export function CollectionEvents({ completed, selected, onSelect, onStart, onInspect }: {
  completed: readonly CollectionEventId[];
  selected?: CollectionEventId;
  onSelect: (id: CollectionEventId) => void;
  onStart: (id: CollectionEventId) => void;
  onInspect: (id: ShipModel) => void;
}) {
  const event = COLLECTION_EVENTS.find(({ id }) => id === selected) ?? COLLECTION_EVENTS[0]!;
  const ship = SHIP_CATALOG.find(({ id }) => id === event.reward);
  const earned = completed.includes(event.id);
  const RewardIcon = earned ? Check : LockKeyhole;

  return <section className="collection-events" aria-labelledby="collection-events-title">
    <h1 id="collection-events-title">События</h1>
    <div className="collection-event-picker" role="group" aria-label="Коллекционные события">
      {COLLECTION_EVENTS.map(({ id, title }) => <button key={id} type="button" className="button ghost"
        aria-pressed={id === event.id} onClick={() => onSelect(id)}>{title}</button>)}
    </div>
    <article key={event.id} className="collection-event" aria-labelledby={`event-title-${event.id}`}>
      <EventHarbor event={event.id} />
      <div className="collection-event-content">
        <header>
          <p className="collection-event-location"><MapPin size={14} aria-hidden="true" /> {event.location}</p>
          <h2 id={`event-title-${event.id}`}>{event.title}</h2>
          <p className="collection-event-description">{event.description}</p>
        </header>
        <p className="collection-event-match">{event.opponent} · {event.size}×{event.size}
          {event.first === 'enemy' && ' · Соперник ходит первым'}</p>
        <div className="collection-event-rule">
          <ArrowRightLeft size={19} aria-hidden="true" />
          <p>{TURN_RULE_TEXT[event.turnRule]}</p>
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
    </article>
  </section>;
}
