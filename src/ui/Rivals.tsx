import { useEffect, useRef } from 'react';
import { ArrowRight, Check, Flag, MapPin, Shell, Ship } from 'lucide-react';
import { ABILITIES, EQUIPMENT_INFO } from '../game/loadout.ts';
import { RIVALS, type RivalId } from '../game/rivals.ts';
import { abilityName } from './BattleOrders.tsx';
import { SHIP_CATALOG } from '../render/catalog.ts';
import './rivals.css';

type Point = readonly [x: number, y: number];
const width = 620;
const height = 232;

function shape(context: CanvasRenderingContext2D, color: string, points: readonly Point[]) {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(...points[0]);
  for (const point of points.slice(1)) context.lineTo(...point);
  context.closePath();
  context.fill();
}

function skyAndWater(context: CanvasRenderingContext2D, colors: [string, string, string, string]) {
  const sky = context.createLinearGradient(0, 0, 0, 105);
  sky.addColorStop(0, colors[0]);
  sky.addColorStop(1, colors[1]);
  context.fillStyle = sky;
  context.fillRect(0, 0, width, 105);

  const sea = context.createLinearGradient(0, 105, 0, height);
  sea.addColorStop(0, colors[2]);
  sea.addColorStop(1, colors[3]);
  context.fillStyle = sea;
  context.fillRect(0, 105, width, height - 105);
}

function ripples(context: CanvasRenderingContext2D, light: string) {
  for (let i = 0; i < 46; i++) {
    const x = (i * 83 + 13) % width;
    const y = 111 + (i * 27) % 115;
    context.fillStyle = i % 4 === 0 ? light : '#daf2d652';
    context.fillRect(x, y, 10 + i % 6 * 6, y < 169 ? 1 : 2);
  }
}

function paintBlueFog(context: CanvasRenderingContext2D) {
  skyAndWater(context, ['#476e84', '#a5c7c1', '#346776', '#589f9b']);
  shape(context, '#779ea4', [[0, 106], [0, 77], [52, 77], [52, 62], [105, 62], [105, 72], [151, 72], [190, 106]]);
  shape(context, '#6b929a', [[411, 106], [455, 99], [455, 87], [498, 87], [498, 72], [554, 72], [554, 87], [620, 87], [620, 106]]);
  context.fillStyle = '#e4efd2';
  context.fillRect(411, 35, 27, 27);
  context.fillStyle = '#c3dad15e';
  context.fillRect(313, 57, 154, 5);
  context.fillRect(24, 89, 192, 8);
  context.fillRect(455, 102, 165, 5);
  ripples(context, '#a9dcd580');

  shape(context, '#305661', [[0, 87], [54, 87], [54, 109], [94, 109], [94, 138], [133, 138], [158, 178], [112, 189], [0, 173]]);
  shape(context, '#4f7980', [[0, 87], [54, 87], [76, 99], [76, 110], [94, 109], [94, 138], [133, 138], [151, 167], [78, 154], [0, 159]]);
  shape(context, '#93b49e', [[0, 76], [44, 76], [54, 87], [76, 99], [0, 100]]);

  context.fillStyle = '#2d4b57';
  context.fillRect(93, 56, 27, 71);
  context.fillStyle = '#c4caba';
  context.fillRect(96, 65, 17, 61);
  context.fillStyle = '#66858a';
  context.fillRect(96, 85, 17, 10);
  context.fillRect(96, 107, 17, 10);
  shape(context, '#3b5e64', [[89, 61], [101, 48], [113, 48], [124, 61]]);
  context.fillStyle = '#efd591';
  context.fillRect(100, 66, 10, 7);
  shape(context, '#e3e2a83a', [[109, 66], [264, 32], [264, 100], [109, 73]]);

  shape(context, '#263c51', [[301, 164], [355, 170], [501, 163], [523, 154], [507, 182], [470, 190], [347, 187], [320, 179]]);
  shape(context, '#668279', [[315, 164], [350, 167], [501, 161], [519, 155], [508, 170], [351, 178]]);
  context.fillStyle = '#334f54';
  context.fillRect(407, 96, 4, 76);
  context.fillRect(463, 112, 3, 55);
  shape(context, '#d9e1cc', [[404, 101], [405, 156], [347, 159], [359, 146], [372, 127]]);
  shape(context, '#a8c6bc', [[413, 111], [436, 129], [449, 153], [413, 157]]);
  shape(context, '#94b7af', [[462, 113], [462, 156], [431, 156], [442, 139]]);
  context.fillStyle = '#efd591';
  context.fillRect(411, 96, 16, 5);

  context.fillStyle = '#a5cfca64';
  context.fillRect(164, 136, 179, 9);
  context.fillRect(247, 183, 94, 7);
  context.fillRect(390, 194, 230, 9);
}

function paintGoldenHarbor(context: CanvasRenderingContext2D) {
  skyAndWater(context, ['#d79458', '#f8dda3', '#457f8a', '#83b8a0']);
  context.fillStyle = '#fff0a6';
  context.fillRect(428, 31, 32, 32);
  context.fillStyle = '#ffe7ac8c';
  context.fillRect(394, 73, 118, 4);
  shape(context, '#c3936c', [[0, 106], [0, 91], [50, 91], [50, 82], [106, 82], [106, 93], [146, 93], [183, 106]]);
  shape(context, '#b18765', [[461, 106], [501, 93], [501, 81], [534, 81], [534, 73], [582, 73], [582, 87], [620, 87], [620, 106]]);
  ripples(context, '#ffe4a5ae');
  for (let i = 0; i < 11; i++) {
    context.fillStyle = i % 2 ? '#f8dfa078' : '#ffd07b9e';
    context.fillRect(432 - i * 3 + (i % 3) * 6, 110 + i * 9, 19 + i * 6, 2);
  }

  shape(context, '#705c59', [[0, 102], [101, 102], [132, 127], [200, 127], [200, 151], [221, 178], [152, 198], [0, 189]]);
  shape(context, '#c1976d', [[0, 101], [97, 101], [125, 126], [183, 126], [206, 163], [152, 178], [0, 164]]);
  shape(context, '#e3b47e', [[0, 105], [98, 105], [168, 138], [178, 146], [95, 150], [0, 134]]);
  context.fillStyle = '#9a6a4e';
  context.fillRect(29, 65, 44, 45);
  context.fillRect(83, 77, 30, 40);
  context.fillStyle = '#d3a16a';
  context.fillRect(29, 65, 23, 45);
  context.fillRect(83, 77, 15, 40);
  shape(context, '#89534b', [[22, 67], [40, 50], [65, 50], [80, 67]]);
  shape(context, '#a5624e', [[78, 78], [93, 63], [106, 63], [119, 78]]);
  context.fillStyle = '#f3dba0';
  context.fillRect(39, 73, 6, 9);
  context.fillRect(90, 84, 5, 7);
  context.fillStyle = '#7c5f51';
  context.fillRect(123, 106, 4, 49);
  shape(context, '#b46855', [[127, 106], [164, 112], [127, 121]]);

  shape(context, '#633f42', [[306, 171], [349, 178], [482, 173], [523, 157], [511, 178], [479, 198], [353, 194], [331, 186]]);
  shape(context, '#b88154', [[313, 171], [354, 174], [480, 169], [514, 157], [505, 174], [477, 183], [357, 184]]);
  context.fillStyle = '#755143';
  context.fillRect(383, 85, 4, 93);
  context.fillRect(443, 78, 4, 99);
  shape(context, '#9f5149', [[346, 107], [392, 104], [412, 122], [408, 145], [355, 151], [348, 138]]);
  shape(context, '#b96950', [[354, 109], [390, 106], [407, 121], [402, 137], [361, 140]]);
  shape(context, '#f1cd88', [[416, 103], [459, 98], [484, 111], [479, 143], [423, 148], [414, 136]]);
  shape(context, '#d9a961', [[423, 137], [479, 130], [479, 143], [423, 148]]);
  shape(context, '#b16451', [[447, 78], [470, 81], [447, 89]]);
  context.fillStyle = '#f6dba1';
  context.fillRect(329, 202, 169, 2);
  context.fillRect(364, 211, 95, 1);
}

function RivalHarbor({ id }: { id: RivalId }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (context) {
      const paint = id === 'blue-fog' ? paintBlueFog : paintGoldenHarbor;
      paint(context);
    }
  }, [id]);

  return <div className="rival-harbor" aria-hidden="true">
    <canvas ref={canvas} width={width} height={height} />
  </div>;
}

export function Rivals({ completed, selected, onSelect, onStart }: {
  completed: readonly RivalId[];
  selected?: RivalId;
  onSelect: (id: RivalId) => void;
  onStart: (id: RivalId) => void;
}) {
  const rival = RIVALS.find(({ id }) => id === selected) ?? RIVALS[0];
  const cleared = completed.includes(rival.id);
  const equipment = rival.loadout.equipment;

  return <section className="rivals" aria-labelledby="rivals-title">
    <header className="rivals-heading">
      <h1 id="rivals-title">Дуэли капитанов</h1>
      <p>Для каждой дуэли верфь выдаёт три корабля на семь палуб.</p>
    </header>
    <div className="rivals-picker" role="group" aria-label="Выбор дуэли">
      {RIVALS.map(({ id, title }) => <button key={id} type="button" className="button ghost"
        aria-pressed={id === rival.id} aria-controls="rival-briefing" onClick={() => onSelect(id)}>
        {title}
      </button>)}
    </div>
    <article id="rival-briefing" className="rival-card" data-rival={rival.id} aria-labelledby="rival-title">
      <RivalHarbor id={rival.id} />
      <div className="rival-details">
        <header>
          <p className="rival-location"><MapPin size={15} aria-hidden="true" /> {rival.location}</p>
          <h2 id="rival-title">{rival.title}</h2>
          <div className="rival-captain">
            <p>{rival.opponent}</p>
            <span>{rival.size}×{rival.size}</span>
          </div>
          <p className="rival-description">{rival.description}</p>
        </header>
        <p className="rival-tactics"><Flag size={17} aria-hidden="true" /> {rival.tactics}</p>
        <section className="rival-fleet" aria-label="Флот соперника">
          <h3>Флот соперника</h3>
          <ul>
            {rival.loadout.ships.map((id) => {
              const ship = SHIP_CATALOG.find((model) => model.id === id)!;
              return <li key={id}>
                <Ship size={16} aria-hidden="true" />
                <span>{ship.name}</span><small>{abilityName(ABILITIES[id], equipment)}</small>
              </li>;
            })}
          </ul>
          {equipment !== 'none' && <p className="rival-equipment">Снаряжение — {EQUIPMENT_INFO[equipment].name}</p>}
        </section>
        <p className="rival-reward">{cleared
          ? <><Check size={17} aria-hidden="true" /> Первая победа записана</>
          : <><Shell size={18} aria-hidden="true" /> <strong>+{rival.bonus}</strong> жемчужин за первую победу</>}</p>
        <button type="button" className="button primary rival-start" onClick={() => onStart(rival.id)}>
          {cleared ? 'Повторить дуэль' : 'Принять вызов'} <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    </article>
  </section>;
}
