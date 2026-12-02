import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Anchor, ArrowLeft, ArrowRight, ChevronDown, History, Shell, Sparkles, Waves } from 'lucide-react';
import {
  BOTTLE_GUARANTEE, BOTTLE_ODDS, BOTTLE_PRICE, BOTTLE_REFUNDS, GUARANTEED_ODDS,
  type BottleEntry, type Economy,
} from '../game/economy.ts';
import { DUEL_PEARLS, FIRST_MISSION_BONUS } from '../profile-data.ts';
import { SHIP_CATALOG, type ShipModel } from '../render/catalog.ts';
import { ExhibitView } from './ExhibitView.tsx';
import './bottle-workshop.css';

type Props = {
  economy: Economy;
  motion: boolean;
  onOpen: () => Promise<BottleEntry | undefined>;
  onInspect: (id: ShipModel) => void;
};

type Selection = { entry: BottleEntry; historical: boolean };

const tones = {
  'Обычный': '#526b55',
  'Редкий': '#216d76',
  'Эпический': '#71519a',
  'Легендарный': '#8a5721',
};
const rarities = Object.keys(BOTTLE_ODDS) as (keyof typeof BOTTLE_ODDS)[];
const catalog = new Map(SHIP_CATALOG.map((ship) => [ship.id, ship]));
const format = new Intl.NumberFormat('ru-RU');

function untilGuarantee(streak: number): string {
  const remaining = BOTTLE_GUARANTEE - streak;
  if (remaining <= 1) return 'Следующая бутылка гарантирует как минимум редкий корабль.';
  return `Как минимум редкий корабль выпадет в течение ${remaining} открытий.`;
}

function ClosedBottle() {
  return <div className="bottle-table" aria-hidden="true">
    <div className="bottle-table-window" />
    <div className="bottle-desk" />
    <div className="bottle-chart" />
    <div className="bottle-compass"><i /></div>
    <div className="bottle-shell"><Shell size={22} /></div>
    <div className="bottle-stand" />
    <div className="bottle-display">
      <div className="bottle-cork" />
      <div className="bottle-neck" />
      <div className="bottle-glass"><span className="bottle-seal"><Anchor size={28} strokeWidth={1.55} /></span></div>
    </div>
  </div>;
}

function BottleOdds() {
  return <details className="bottle-details">
    <summary><Waves size={18} aria-hidden="true" /> Шансы и гарантия <ChevronDown size={17} className="bottle-disclosure" aria-hidden="true" /></summary>
    <div className="bottle-details-body">
      <table className="bottle-odds">
        <caption>Вероятности по редкости и возврат жемчуга за повтор</caption>
        <thead><tr><th scope="col">Редкость</th><th scope="col">Шанс</th><th scope="col">С гарантией</th><th scope="col">Возврат</th></tr></thead>
        <tbody>{rarities.map((rarity) => <tr key={rarity}>
          <th scope="row" style={{ color: tones[rarity] }}>{rarity}</th>
          <td>{BOTTLE_ODDS[rarity]}%</td><td>{GUARANTEED_ODDS[rarity]}%</td><td>{BOTTLE_REFUNDS[rarity]}</td>
        </tr>)}</tbody>
      </table>
      <p>У каждого корабля внутри одной редкости одинаковый шанс.</p>
      <p>После {BOTTLE_GUARANTEE - 1} обычных кораблей подряд следующая бутылка гарантирует как минимум редкий корабль.</p>
    </div>
  </details>;
}

function EarnPearls() {
  return <details className="bottle-details">
    <summary><Shell size={18} aria-hidden="true" /> Где заработать жемчуг <ChevronDown size={17} className="bottle-disclosure" aria-hidden="true" /></summary>
    <div className="bottle-details-body">
      <dl className="bottle-earn">
        <div><dt>Победа в одиночном бою</dt><dd>+{DUEL_PEARLS.win}</dd></div>
        <div><dt>Поражение в одиночном бою</dt><dd>+{DUEL_PEARLS.loss}</dd></div>
        <div><dt>Первая победа в миссии кампании</dt><dd>+{DUEL_PEARLS.win + FIRST_MISSION_BONUS}</dd></div>
      </dl>
      <div className="bottle-result-actions">
        <a className="button ghost" href="#battle">Одиночный бой</a>
        <a className="button ghost" href="#campaign">К кампании</a>
      </div>
    </div>
  </details>;
}

export function BottleWorkshop({ economy, motion, onOpen, onInspect }: Props) {
  const [selected, setSelected] = useState<Selection>();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string>();
  const pending = useRef(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef(false);
  const enough = economy.pearls >= BOTTLE_PRICE;
  const result = selected && catalog.get(selected.entry.ship);

  useEffect(() => {
    if (selected) resultHeading.current?.focus();
    else if (returnFocus.current) {
      const target = openButton.current?.disabled ? heading.current : openButton.current;
      target?.focus();
      returnFocus.current = false;
    }
  }, [selected]);

  async function open() {
    if (pending.current || !enough) return;
    pending.current = true;
    setOpening(true);
    setError(undefined);
    try {
      const entry = await onOpen();
      if (entry) setSelected({ entry, historical: false });
      else setError('Проверьте баланс и попробуйте открыть бутылку снова.');
    } catch {
      setError('Произошла ошибка при открытии бутылки. Попробуйте ещё раз.');
    } finally {
      pending.current = false;
      setOpening(false);
    }
  }

  function backToTable() {
    returnFocus.current = true;
    setSelected(undefined);
  }

  return <section className="bottle-workshop" aria-labelledby="bottle-workshop-title">
    <header className="bottle-heading">
      <h1 id="bottle-workshop-title" ref={heading} tabIndex={-1}>Бутылки</h1>
      <p className="bottle-balance" role="status"><Shell size={18} aria-hidden="true" /><span>Жемчуг</span> <strong>{format.format(economy.pearls)}</strong></p>
    </header>

    {selected && result ? <article className="bottle-result bottle-panel" aria-labelledby="bottle-result-title"
      key={selected.entry.number} data-animate={motion && !selected.historical || undefined}
      style={{ '--bottle-rarity': tones[result.rarity] } as CSSProperties}>
      <ExhibitView model={result.id} bottled />
      <div className="bottle-result-copy">
        <div className="bottle-result-tags">
          <span className="bottle-rarity"><Sparkles size={14} aria-hidden="true" /> {result.rarity}</span>
          {selected.entry.guaranteed && <span className="bottle-result-guarantee">С гарантией</span>}
          {selected.historical && <span className="bottle-result-serial">Открытие №{selected.entry.number}</span>}
        </div>
        <h2 id="bottle-result-title" ref={resultHeading} tabIndex={-1}>{result.name}</h2>
        <p>{selected.entry.refund > 0 ? `Корабль уже в коллекции. Возврат ${format.format(selected.entry.refund)} жемчужин.` : result.description}</p>
        <div className="bottle-result-actions">
          <button type="button" className="button ghost" onClick={backToTable}><ArrowLeft size={17} aria-hidden="true" /> К верстаку</button>
          <button type="button" className="button primary" onClick={() => onInspect(result.id)}>В коллекцию <ArrowRight size={17} aria-hidden="true" /></button>
        </div>
      </div>
    </article> : <article className="bottle-panel bottle-station" aria-busy={opening}>
      <ClosedBottle />
      <div className="bottle-station-controls">
        <p className="bottle-guarantee"><Sparkles size={16} aria-hidden="true" /> {untilGuarantee(economy.streak)}</p>
        <button type="button" className="button primary bottle-open" onClick={() => void open()} disabled={!enough} aria-disabled={opening || undefined}
          ref={openButton} aria-describedby={!enough ? 'bottle-shortfall' : undefined}>
          <span>{opening ? 'Открываем…' : 'Открыть бутылку'}</span>
          <span className="bottle-price" aria-label={`${BOTTLE_PRICE} жемчужин`}><Shell size={17} aria-hidden="true" /> {BOTTLE_PRICE}</span>
        </button>
        {!enough && <p className="bottle-shortfall" id="bottle-shortfall">Чтобы открыть бутылку, нужно ещё {format.format(BOTTLE_PRICE - economy.pearls)} жемч.</p>}
        {error && <p className="bottle-error" role="alert">{error}</p>}
      </div>
    </article>}

    <BottleOdds />
    <EarnPearls />
    <section className="bottle-history" aria-labelledby="bottle-history-title">
      <h2 id="bottle-history-title"><History size={19} aria-hidden="true" /> Журнал открытий</h2>
      {economy.history.length === 0 ? <p className="bottle-empty">Здесь появятся открытые бутылки.</p> : <ol className="bottle-history-list">
        {economy.history.map((entry) => {
          const ship = catalog.get(entry.ship)!;
          const current = selected?.entry.number === entry.number;
          return <li key={entry.number}>
            <button type="button" className="bottle-history-entry" aria-pressed={current} disabled={opening}
              style={{ '--bottle-rarity': tones[ship.rarity] } as CSSProperties}
              onClick={() => setSelected({ entry, historical: true })}>
              <span className="bottle-history-mark" aria-hidden="true"><Anchor size={18} /></span>
              <span className="bottle-history-name"><strong>{ship.name}</strong><small>{ship.rarity}{entry.guaranteed && ' · с гарантией'}</small></span>
              <span className="bottle-history-number">№{entry.number}{entry.refund > 0 && <small>+{entry.refund} жемч.</small>}</span>
            </button>
          </li>;
        })}
      </ol>}
    </section>
  </section>;
}
