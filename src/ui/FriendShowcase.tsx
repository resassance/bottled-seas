import { useState, type CSSProperties } from 'react';
import { Anchor, ArrowUpRight, EyeOff, Heart, Ship, ShipWheel } from 'lucide-react';
import type { CaptainStats, CrewProfile, CrewShowcase } from '../online/protocol.ts';
import { SHIP_CATALOG, type ShipModel } from '../render/catalog.ts';
import { ExhibitView } from './ExhibitView.tsx';
import './friend-showcase.css';

function ShowcaseExhibit({ showcase, model }: { showcase: CrewShowcase; model: ShipModel }) {
  const ship = SHIP_CATALOG.find(({ id }) => id === model)!;
  return <section className="museum panel friend-exhibit" aria-label="Осмотр корабля">
    <ExhibitView model={model} bottled biome={showcase.biome} />
    <div className="museum-description" aria-live="polite">
      <div>
        <span className="eyebrow rarity" style={{ '--accent': ship.accent } as CSSProperties}>{ship.rarity}</span>
        <h2>{ship.name}</h2>
        <p>{ship.description}</p>
      </div>
      {showcase.favorite === model && <span className="friend-favorite" title="Избранный корабль">
        <Heart size={19} aria-hidden="true" fill="currentColor" />
        <span>Избранный</span>
      </span>}
    </div>
  </section>;
}

function SharedBottles({ showcase }: { showcase: CrewShowcase }) {
  const [selected, setSelected] = useState<ShipModel>();
  const model = selected && showcase.ships.includes(selected) ? selected : showcase.favorite;
  const ships = [showcase.favorite, ...showcase.ships.filter((id) => id !== showcase.favorite)];

  return <>
    <ShowcaseExhibit showcase={showcase} model={model} />
    <section className="friend-cabinet" aria-labelledby="friend-collection-title">
      <div className="friend-cabinet-heading">
        <h2 id="friend-collection-title">Витрина</h2>
        <span className="friend-cabinet-count">Кораблей · {ships.length}</span>
      </div>
      <ul className="friend-bottles">
        {ships.map((id) => {
          const ship = SHIP_CATALOG.find((item) => item.id === id)!;
          const FavoriteIcon = id === showcase.favorite ? Heart : Ship;
          return <li key={id}>
            <button type="button" className="catalog-item friend-bottle" aria-pressed={model === id} onClick={() => setSelected(id)}
              style={{ '--accent': ship.accent } as CSSProperties}>
              <FavoriteIcon className="catalog-icon" size={18} aria-hidden="true" />
              <span className="catalog-item-text"><strong>{ship.name}</strong><small>{ship.rarity}</small></span>
            </button>
          </li>;
        })}
      </ul>
    </section>
  </>;
}

function FriendStats({ stats }: { stats: CaptainStats }) {
  return <section className="friend-cabinet" aria-labelledby="friend-stats-title">
    <h2 id="friend-stats-title">Сетевые бои</h2>
    <dl className="friend-stats">
      <div><dt>Матчи</dt><dd>{stats.played.toLocaleString('ru-RU')}</dd></div>
      <div><dt>Победы</dt><dd>{stats.wins.toLocaleString('ru-RU')}</dd></div>
      <div><dt>Поражения</dt><dd>{stats.losses.toLocaleString('ru-RU')}</dd></div>
      <div><dt>Опыт</dt><dd>{stats.points.toLocaleString('ru-RU')}</dd></div>
    </dl>
  </section>;
}

export function FriendShowcase({ profile }: { profile: CrewProfile }) {
  return <section className="friend-showcase" aria-labelledby="friend-showcase-title">
    <header className="friend-showcase-heading">
      <div>
        <h1 id="friend-showcase-title" dir="auto">{profile.captain.name}</h1>
        <code>{profile.captain.code}</code>
      </div>
      <ShipWheel className="friend-showcase-mark" size={36} strokeWidth={1.3} aria-hidden="true" />
    </header>
    {profile.showcase ? <SharedBottles key={profile.captain.code} showcase={profile.showcase} /> :
      <div className="friend-cabinet friend-showcase-empty"><EyeOff size={23} aria-hidden="true" /><p>Витрина закрыта.</p></div>}
    {profile.stats && <FriendStats stats={profile.stats} />}
  </section>;
}

export function OwnShowcase({ draft, shared, busy, error, onFavorite, onShare, onHide }: {
  draft: CrewShowcase;
  shared: CrewShowcase | null;
  busy: boolean;
  error?: string;
  onFavorite: (id: ShipModel) => void;
  onShare: () => void;
  onHide: () => void;
}) {
  const pendingChanges = shared && (shared.favorite !== draft.favorite || shared.biome !== draft.biome
    || shared.ships.length !== draft.ships.length || draft.ships.some((id) => !shared.ships.includes(id)));
  return <section className="friend-showcase" aria-labelledby="own-showcase-title">
    <header className="friend-showcase-heading">
      <div>
        <h1 id="own-showcase-title">Моя витрина</h1>
        <p role="status">{shared ? 'Витрина открыта для друзей.' : 'Витрина видна только вам.'}</p>
      </div>
      <Anchor className="friend-showcase-mark" size={34} strokeWidth={1.3} aria-hidden="true" />
    </header>
    <ShowcaseExhibit showcase={draft} model={draft.favorite} />
    <section className="friend-cabinet friend-showcase-controls" aria-label="Настройки витрины">
      <label htmlFor="showcase-favorite">Избранный корабль</label>
      <select id="showcase-favorite" value={draft.favorite} disabled={busy}
        onChange={(event) => onFavorite(event.currentTarget.value as ShipModel)}>
        {SHIP_CATALOG.filter(({ id }) => draft.ships.includes(id)).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
      <p>Друзья увидят избранный корабль, текущую коллекцию и статистику сетевых боёв.</p>
      {pendingChanges && <p className="friend-showcase-pending">Обновите витрину, чтобы показать изменения друзьям.</p>}
      {error && <p className="friend-showcase-error" role="alert">{error}</p>}
      <div className="friend-showcase-actions">
        <button type="button" className="button primary" disabled={busy} onClick={onShare}>
          {shared ? 'Обновить витрину' : 'Поделиться витриной'} <ArrowUpRight size={16} aria-hidden="true" />
        </button>
        {shared && <button type="button" className="button ghost" disabled={busy} onClick={onHide}>
          Скрыть витрину <EyeOff size={16} aria-hidden="true" />
        </button>}
      </div>
    </section>
  </section>;
}
