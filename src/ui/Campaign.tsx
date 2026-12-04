import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Anchor, ArrowRight, Check, ChevronLeft, ClipboardList, Compass, Crosshair, Flag, Gift, LifeBuoy,
  LockKeyhole, Map, Navigation, Sparkles, Waves,
} from 'lucide-react';
import { MISSIONS, findMission, missionAvailable, type CampaignProgress, type DialogueLine, type Mission, type MissionId } from '../game/campaign.ts';
import { SHIP_CATALOG, type ShipModel } from '../render/catalog.ts';
import { ExhibitView } from './ExhibitView.tsx';
import './campaign.css';

type Props = {
  progress: CampaignProgress;
  unlocked: ShipModel[];
  showReward?: MissionId;
  onSeen: (id: MissionId) => void;
  onStart: (id: MissionId) => void;
  onClaim: (id: MissionId) => Promise<void>;
  onInspect: (id: ShipModel) => void;
};

type Flow =
  | { phase: 'route' }
  | { phase: 'intro'; id: MissionId; line: number }
  | { phase: 'outro'; id: MissionId; line: number; ownedAlready: boolean }
  | { phase: 'sealed' | 'opened'; id: MissionId; ownedAlready: boolean };

type Point = readonly [number, number];
const chartWidth = 620;
const chartHeight = 420;
const stops = {
  practice: { position: [113, 306], icon: LifeBuoy },
  'harbor-duel': { position: [302, 232], icon: Anchor },
  lighthouse: { position: [475, 110], icon: Flag },
} as const;

function path(context: CanvasRenderingContext2D, points: readonly Point[], fill: string) {
  context.fillStyle = fill;
  context.beginPath();
  for (const [index, point] of points.entries()) {
    if (index === 0) context.moveTo(...point);
    else context.lineTo(...point);
  }
  context.closePath();
  context.fill();
}

function island(context: CanvasRenderingContext2D, coast: Point[], center: Point, seed: number) {
  const layer = (scale: number, yOffset = 0) => coast.map(([x, y]) => [
    center[0] + (x - center[0]) * scale,
    center[1] + (y - center[1]) * scale + yOffset,
  ] as const);
  path(context, layer(1.065, 7), '#79c2b5');
  path(context, layer(1.02, 5), '#bdab7f');
  path(context, coast, '#f0d5a0');
  path(context, layer(0.865, -4), '#b2be78');
  path(context, layer(0.735, -7), '#91a66b');
  context.save();
  context.clip();
  for (let dot = 0; dot < 41; dot++) {
    const x = center[0] + ((dot * 29 + seed * 31) % 132) - 66;
    const y = center[1] + ((dot * 67 + seed * 13) % 100) - 50;
    const size = 1 + dot % 5;
    context.fillStyle = dot % 3 ? '#e8d79a8c' : '#5b86545c';
    context.fillRect(x, y, size * 1.8, size);
  }
  context.restore();
}

function palms(context: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  path(context, [[-2, 13], [2, 13], [6, -7], [3, -8]], '#8a6945');
  path(context, [[4, -8], [-1, -16], [-16, -13], [-21, -7], [-10, -8], [-6, -5]], '#497d56');
  path(context, [[6, -7], [10, -17], [23, -16], [28, -8], [17, -12], [12, -5]], '#5d9060');
  path(context, [[5, -7], [12, -8], [22, -1], [25, 8], [15, 4], [10, -1]], '#709f66');
  path(context, [[4, -6], [-9, -11], [-13, -1], [-11, 7], [-4, 1]], '#6d9d5e');
  context.restore();
}

function paintChart(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const water = context.createLinearGradient(0, 0, chartWidth, chartHeight);
  water.addColorStop(0, '#c4e7d6');
  water.addColorStop(0.65, '#9ed8cc');
  water.addColorStop(1, '#7dc6bd');
  context.fillStyle = water;
  context.fillRect(0, 0, chartWidth, chartHeight);
  context.strokeStyle = '#48948f24';
  context.lineWidth = 1;
  context.setLineDash([3, 7]);
  for (let line = 24; line < chartWidth; line += 35) {
    context.beginPath();
    context.moveTo(line, 0);
    context.lineTo(line, chartHeight);
    if (line < chartHeight) {
      context.moveTo(0, line);
      context.lineTo(chartWidth, line);
    }
    context.stroke();
  }
  context.setLineDash([]);
  for (let trickle = 0; trickle < 60; trickle++) {
    const x = (trickle * 149 + 11) % chartWidth;
    const y = (trickle * 67 + 23) % chartHeight;
    context.strokeStyle = trickle % 2 ? '#fffdeb75' : '#4daca261';
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + 8, y - 2);
    context.lineTo(x + 17, y);
    context.stroke();
  }
  island(context, [[-35, 324], [25, 291], [55, 310], [75, 306], [101, 344], [142, 358], [163, 384], [119, 433], [-25, 431]], [43, 369], 2);
  island(context, [[218, 251], [224, 227], [265, 205], [304, 209], [321, 251], [363, 250], [387, 226], [358, 187], [390, 172], [428, 191], [430, 218], [400, 266], [355, 306], [310, 297], [284, 260], [247, 273]], [335, 245], 3);
  island(context, [[403, 79], [424, 51], [451, 56], [488, 41], [518, 18], [573, 30], [608, 67], [627, 115], [603, 149], [541, 162], [493, 139], [495, 104], [453, 108], [421, 121]], [529, 96], 6);
  island(context, [[12, 104], [11, 88], [35, 69], [53, 70], [74, 95], [43, 110]], [41, 92], 4);
  island(context, [[493, 300], [508, 275], [533, 265], [560, 286], [542, 310]], [522, 291], 7);
  palms(context, 42, 335, 0.97);
  palms(context, 83, 368, 0.8);
  palms(context, 265, 232, 0.72);
  palms(context, 392, 209, 0.89);
  palms(context, 585, 92, 1.05);
  context.save();
  context.translate(350, 253);
  context.rotate(-0.22);
  context.fillStyle = '#a27b56';
  context.fillRect(-5, -1, 42, 9);
  context.fillRect(23, -9, 10, 24);
  context.fillStyle = '#d5aa70';
  for (let plank = 0; plank < 7; plank++) context.fillRect(-4 + plank * 6, 0, 2, 7);
  context.restore();
  context.fillStyle = '#f3e0b2';
  context.fillRect(518, 56, 21, 41);
  context.fillStyle = '#b85e4b';
  context.fillRect(518, 70, 21, 8);
  context.fillRect(518, 88, 21, 6);
  context.fillStyle = '#fff1b3';
  context.fillRect(515, 47, 27, 12);
  path(context, [[513, 48], [529, 35], [544, 48]], '#aa5748');
  context.fillStyle = '#624f42';
  context.fillRect(526, 83, 5, 14);
  context.strokeStyle = '#397e786b';
  context.lineWidth = 3.4;
  context.setLineDash([6, 8]);
  context.beginPath();
  context.moveTo(113, 306);
  context.bezierCurveTo(151, 306, 194, 242, 302, 232);
  context.bezierCurveTo(407, 220, 413, 133, 475, 110);
  context.stroke();
  context.setLineDash([]);
  context.save();
  context.translate(548, 338);
  context.strokeStyle = '#266d66a0';
  context.lineWidth = 1.4;
  context.beginPath();
  context.arc(0, 0, 24, 0, Math.PI * 2);
  context.stroke();
  for (let turn = 0; turn < 4; turn++) {
    path(context, [[1, -33], [5, -5], [0, 0], [-4, -5]], turn % 2 ? '#fbefc0' : '#357b73');
    context.rotate(Math.PI / 2);
  }
  context.restore();
}

function RouteChart({ progress, selected, onSelect }: { progress: CampaignProgress; selected: MissionId; onSelect: (id: MissionId) => void }) {
  const chart = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (chart.current) paintChart(chart.current); }, []);
  return <div className="campaign-chart" role="group" aria-label="Карта Солнечной бухты">
    <canvas ref={chart} width={chartWidth} height={chartHeight} aria-hidden="true" />
    {MISSIONS.map((mission) => {
      const { position: [x, y], icon: Landmark } = stops[mission.id];
      const available = missionAvailable(progress, mission.id);
      const cleared = progress.cleared.includes(mission.id);
      const prize = cleared && !progress.claimed.includes(mission.id);
      const Icon = prize ? Gift : cleared ? Check : available ? Landmark : LockKeyhole;
      return <button type="button" key={mission.id} className="campaign-stop"
        style={{ '--stop-x': `${x / chartWidth * 100}%`, '--stop-y': `${y / chartHeight * 100}%` } as CSSProperties}
        aria-pressed={selected === mission.id} data-locked={!available || undefined} data-prize={prize || undefined}
        aria-label={`${mission.location}, ${prize ? 'награда доступна' : cleared ? 'пройдено' : available ? 'доступно' : 'закрыто'}`}
        onClick={() => onSelect(mission.id)}>
        <span className="campaign-stop-marker"><Icon size={19} aria-hidden="true" /></span>
        <span className="campaign-stop-caption" aria-hidden="true">{mission.location}</span>
      </button>;
    })}
  </div>;
}

function defaultMission(progress: CampaignProgress): MissionId {
  const pending = MISSIONS.find(({ id }) => progress.cleared.includes(id) && !progress.claimed.includes(id));
  const next = MISSIONS.find(({ id }) => missionAvailable(progress, id) && !progress.cleared.includes(id));
  return (pending ?? next ?? MISSIONS[0]).id;
}

function rewardFlow(mission: Mission, progress: CampaignProgress, unlocked: ShipModel[]): Flow {
  const ownedAlready = unlocked.includes(mission.reward);
  if (progress.claimed.includes(mission.id)) return { phase: 'opened', id: mission.id, ownedAlready: true };
  if (!mission.outro.length) return { phase: 'sealed', id: mission.id, ownedAlready };
  return { phase: 'outro', id: mission.id, line: 0, ownedAlready };
}

function Dialogue({ lines, line, action, onNext, onPrevious, onSkip }: {
  lines: readonly DialogueLine[]; line: number; action: string; onNext: () => void; onPrevious: () => void; onSkip?: () => void;
}) {
  const current = lines[line];
  return <div className="campaign-dialogue">
    <div className="campaign-dialogue-note" aria-live="polite" aria-atomic="true">
      <span className="campaign-speaker"><Compass size={17} aria-hidden="true" /> {current.speaker}</span>
      <p>{current.text}</p>
    </div>
    <div className="campaign-dialogue-footer">
      <div className="campaign-dialogue-progress" aria-label={`Реплика ${line + 1} из ${lines.length}`}>
        {lines.map((_, index) => <i key={index} data-past={index <= line || undefined} aria-hidden="true" />)}
      </div>
      {line > 0 && <button type="button" className="icon-button campaign-previous" aria-label="Предыдущая реплика" onClick={onPrevious}><ChevronLeft size={19} aria-hidden="true" /></button>}
      {onSkip && <button type="button" className="button ghost" onClick={onSkip}>Пропустить диалог</button>}
      <button type="button" className="button primary" onClick={onNext}>{line < lines.length - 1 ? 'Далее' : action} <ArrowRight size={16} aria-hidden="true" /></button>
    </div>
  </div>;
}

export function Campaign({ progress, unlocked, showReward, onSeen, onStart, onClaim, onInspect }: Props) {
  const [selected, setSelected] = useState<MissionId>(() => showReward ?? defaultMission(progress));
  const [claiming, setClaiming] = useState(false);
  const [flow, setFlow] = useState<Flow>(() => {
    const reward = showReward && findMission(showReward);
    return reward && progress.cleared.includes(reward.id) ? rewardFlow(reward, progress, unlocked) : { phase: 'route' };
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const previousPhase = useRef(flow.phase);

  useEffect(() => {
    if (previousPhase.current !== flow.phase) heading.current?.focus();
    previousPhase.current = flow.phase;
  }, [flow.phase]);

  const mission = findMission(flow.phase === 'route' ? selected : flow.id) ?? MISSIONS[0];
  const reward = SHIP_CATALOG.find(({ id }) => id === mission.reward)!;
  const available = missionAvailable(progress, mission.id);
  const cleared = progress.cleared.includes(mission.id);
  const pendingPrize = cleared && !progress.claimed.includes(mission.id);
  const nextMission = MISSIONS[MISSIONS.indexOf(mission) + 1];
  const atRoute = flow.phase === 'route';

  function start() {
    onSeen(mission.id);
    onStart(mission.id);
  }

  function prepare() {
    if (mission.intro.length) setFlow({ phase: 'intro', id: mission.id, line: 0 });
    else start();
  }

  function backToRoute(id: MissionId = mission.id) {
    setSelected(id);
    setFlow({ phase: 'route' });
  }

  return <section className="campaign" aria-labelledby="campaign-title">
    <header className="campaign-heading">
      <div>
        <p className="campaign-kicker"><Map size={15} aria-hidden="true" /> Кампания</p>
        <h1 id="campaign-title" ref={heading} tabIndex={-1}>{atRoute ? 'Огни Солнечной бухты' : mission.title}</h1>
      </div>
      {atRoute
        ? <span className="campaign-count" aria-label={`${progress.cleared.length} из ${MISSIONS.length} миссий пройдено`}><Flag size={16} aria-hidden="true" /> {progress.cleared.length}/{MISSIONS.length}</span>
        : !showReward && <button type="button" className="button ghost campaign-back" onClick={() => backToRoute()}><ChevronLeft size={16} aria-hidden="true" /> К карте</button>}
    </header>

    {atRoute && <>
      <RouteChart progress={progress} selected={selected} onSelect={setSelected} />
      <article className="campaign-log" aria-labelledby="campaign-mission-title">
        <div className="campaign-log-title">
          <div><p><Navigation size={13} aria-hidden="true" /> {mission.location}</p><h2 id="campaign-mission-title">{mission.title}</h2></div>
          {cleared && <span>{pendingPrize ? <Gift size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />} {pendingPrize ? 'Есть награда' : 'Пройдено'}</span>}
        </div>
        <p className="campaign-summary">{mission.description}</p>
        <dl className="campaign-mission-facts">
          <div><dt>Поле</dt><dd>{mission.size}×{mission.size}</dd></div>
          <div><dt>Награда</dt><dd>{reward.name}</dd></div>
        </dl>
        {available
          ? <div className="campaign-mission-actions">
            {pendingPrize && <button type="button" className="button primary" onClick={() => setFlow(rewardFlow(mission, progress, unlocked))}><Gift size={17} aria-hidden="true" /> Забрать награду</button>}
            <button type="button" className={pendingPrize ? 'button ghost' : 'button primary'} onClick={prepare}>
              {cleared ? 'Повторить бой' : 'Начать миссию'} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
          : <p className="campaign-locked"><LockKeyhole size={16} aria-hidden="true" /> Пройдите предыдущую миссию.</p>}
      </article>
      <div className="campaign-activities">
        <a className="button ghost" href="#expeditions"><Compass size={17} aria-hidden="true" /> Морские экспедиции <ArrowRight size={16} aria-hidden="true" /></a>
        <a className="button ghost" href="#events"><Sparkles size={17} aria-hidden="true" /> Коллекционные события <ArrowRight size={16} aria-hidden="true" /></a>
        <a className="button ghost" href="#challenges"><Crosshair size={17} aria-hidden="true" /> Испытания <ArrowRight size={16} aria-hidden="true" /></a>
        <a className="button ghost" href="#assignments"><ClipboardList size={17} aria-hidden="true" /> Поручения <ArrowRight size={16} aria-hidden="true" /></a>
        <a className="button ghost" href="#rivals"><Flag size={17} aria-hidden="true" /> Дуэли капитанов <ArrowRight size={16} aria-hidden="true" /></a>
      </div>
    </>}

    {flow.phase === 'intro' && <Dialogue lines={mission.intro} line={flow.line} action="В бой"
      onPrevious={() => setFlow({ ...flow, line: flow.line - 1 })}
      onNext={() => flow.line + 1 === mission.intro.length ? start() : setFlow({ ...flow, line: flow.line + 1 })}
      onSkip={progress.seen.includes(mission.id) ? start : undefined} />}

    {flow.phase === 'outro' && <Dialogue lines={mission.outro} line={flow.line} action="К награде"
      onPrevious={() => setFlow({ ...flow, line: flow.line - 1 })}
      onNext={() => flow.line + 1 === mission.outro.length
        ? setFlow({ phase: 'sealed', id: mission.id, ownedAlready: flow.ownedAlready })
        : setFlow({ ...flow, line: flow.line + 1 })} />}

    {flow.phase === 'sealed' && <article className="campaign-bottle-prize">
      <div className="campaign-bottle-silhouette" aria-hidden="true"><span><Waves size={44} /><Sparkles size={31} /></span></div>
      <h2>Бутылка из бухты</h2>
      <button type="button" className="button primary" disabled={claiming} onClick={async () => {
        setClaiming(true);
        try {
          if (!progress.claimed.includes(mission.id)) await onClaim(mission.id);
          setFlow((current) => current === flow ? { ...flow, phase: 'opened' } : current);
        } finally {
          setClaiming(false);
        }
      }}><Gift size={17} aria-hidden="true" /> Открыть бутылку</button>
    </article>}

    {flow.phase === 'opened' && <article className="campaign-reveal" aria-label="Награда за миссию">
      <ExhibitView model={reward.id} bottled />
      <div className="campaign-reveal-copy">
        <p className="campaign-kicker"><Sparkles size={15} aria-hidden="true" /> {flow.ownedAlready ? 'Уже в коллекции' : 'Новый корабль'}</p>
        <h2>{reward.name}</h2>
        <p>{flow.ownedAlready ? 'Награда отмечена в журнале главы.' : reward.description}</p>
        <div className="campaign-mission-actions">
          <button type="button" className="button primary" onClick={() => onInspect(reward.id)}><Anchor size={17} aria-hidden="true" /> В коллекцию</button>
          {nextMission && missionAvailable(progress, nextMission.id) && <button type="button" className="button ghost" onClick={() => backToRoute(nextMission.id)}>
            Следующая миссия <ArrowRight size={16} aria-hidden="true" />
          </button>}
        </div>
      </div>
    </article>}
  </section>;
}
