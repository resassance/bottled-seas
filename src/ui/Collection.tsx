import { useState } from 'react';
import type { CSSProperties } from 'react';
import { Anchor, ArrowRight, Heart, LockKeyhole, Shell, Ship } from 'lucide-react';
import { COLLECTION_EVENTS } from '../game/collection-events.ts';
import { SHIP_CATALOG } from '../render/catalog.ts';
import { EXHIBIT_BIOMES, isExhibitBiome } from '../render/biomes.ts';
import type { ShipModel } from '../render/catalog.ts';
import { useProfile } from '../profile.ts';
import { DUEL_SHIP_REWARDS } from '../profile-data.ts';
import { ExhibitView } from './ExhibitView.tsx';

type Filter = 'owned' | 'favorites' | 'catalog';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'owned', label: 'Мои корабли' }, { id: 'favorites', label: 'Избранное' }, { id: 'catalog', label: 'Все корабли' },
];

export function Collection({ selected, onSelect }: { selected?: ShipModel; onSelect: (id: ShipModel) => void }) {
  const profile = useProfile((store) => store.profile);
  const toggleFavorite = useProfile((store) => store.toggleFavorite);
  const feature = useProfile((store) => store.feature);
  const setBiome = useProfile((store) => store.setBiome);
  const [filter, setFilter] = useState<Filter>('owned');
  const [bottled, setBottled] = useState(true);
  const choice = selected ?? profile.featured;
  const activeId = filter === 'owned' && !profile.unlocked.includes(choice) ? profile.featured : choice;
  const active = SHIP_CATALOG.find((ship) => ship.id === activeId) ?? SHIP_CATALOG[0];
  const owned = profile.unlocked.includes(active.id);
  const favorite = profile.favorites.includes(active.id);
  const duelReward = DUEL_SHIP_REWARDS.includes(active.id);
  const event = COLLECTION_EVENTS.find(({ reward }) => reward === active.id);
  const displayed = SHIP_CATALOG.filter((ship) =>
    filter === 'catalog' || (filter === 'owned' ? profile.unlocked : profile.favorites).includes(ship.id));

  function chooseFilter(next: Filter) {
    setFilter(next);
    const allowed = next === 'catalog' ? SHIP_CATALOG.map((ship) => ship.id)
      : next === 'owned' ? profile.unlocked : profile.favorites;
    if (!allowed.includes(active.id) && allowed[0]) onSelect(allowed[0]);
  }

  return <>
    <header className="page-heading">
      <h1>Коллекция</h1>
      <span className="collection-count" aria-label={`${profile.unlocked.length} из ${SHIP_CATALOG.length} кораблей`}>
        {profile.unlocked.length} / {SHIP_CATALOG.length}
      </span>
    </header>
    <a className="collection-bottles" href="#bottles">
      <Shell size={20} aria-hidden="true" />
      <strong>Коллекционные бутылки</strong>
      <span>{profile.economy.pearls.toLocaleString('ru-RU')} жемч.</span>
      <ArrowRight size={17} aria-hidden="true" />
    </a>
    <div className="collection-layout">
      <section className="museum panel" aria-label="Осмотр корабля">
        {owned ? <ExhibitView model={active.id} bottled={bottled} /> : <div className="locked-exhibit">
          <LockKeyhole size={36} strokeWidth={1.3} />
          <p>{event ? `Награда за победу в событии «${event.title}».`
            : duelReward ? 'Открывается за победы в морском бою или может выпасть из бутылки.' : 'Этот корабль можно найти в коллекционной бутылке.'}</p>
          <a className="button primary" href={event ? `#events/featured/${event.id}` : duelReward ? '#battle' : '#bottles'}>
            {event ? 'К событию' : duelReward ? 'Начать бой' : 'К бутылкам'}
          </a>
        </div>}
        <div className="museum-description">
          <div>
            <span className="eyebrow rarity" style={{ '--accent': active.accent } as CSSProperties}>{active.rarity}</span>
            <h2>{active.name}</h2>
            <p>{active.description}</p>
          </div>
          {owned && <button className={'icon-button favorite-button' + (favorite ? ' selected' : '')}
            type="button" aria-label={favorite ? 'Убрать из избранного' : 'Добавить в избранное'} aria-pressed={favorite}
            onClick={() => toggleFavorite(active.id)}><Heart size={22} fill={favorite ? 'currentColor' : 'none'} /></button>}
        </div>
        {owned && <div className="museum-toolbar">
          <div className="segmented" aria-label="Вид экспоната">
            <button type="button" aria-pressed={bottled} onClick={() => setBottled(true)}>В бутылке</button>
            <button type="button" aria-pressed={!bottled} onClick={() => setBottled(false)}>Только корабль</button>
          </div>
          <button type="button" className="button ghost" disabled={active.id === profile.featured}
            onClick={() => feature(active.id)}><Anchor size={16} />
            {active.id === profile.featured ? 'В мастерской' : 'Поставить в мастерскую'}
          </button>
        </div>}
        {owned && bottled && <label className="museum-biome">
          Оформление диорамы
          <select value={profile.biome} onChange={(event) => {
            const next = event.currentTarget.value;
            if (isExhibitBiome(next)) void setBiome(next);
          }}>
            {EXHIBIT_BIOMES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>}
      </section>
      <section className="catalog" aria-label="Список кораблей">
        <div className="catalog-filter" aria-label="Фильтр кораблей">
          {FILTERS.map(({ id, label }) => <button type="button" key={id} aria-pressed={filter === id}
            onClick={() => chooseFilter(id)}>{label}</button>)}
        </div>
        <div className="catalog-list">
          {displayed.map((ship) => {
            const isOwned = profile.unlocked.includes(ship.id);
            return <button key={ship.id} type="button" aria-pressed={active.id === ship.id} className="catalog-item"
              style={{ '--accent': ship.accent } as CSSProperties} onClick={() => onSelect(ship.id)}>
              <span className="catalog-icon">{isOwned ? <Ship size={19} /> : <LockKeyhole size={17} />}</span>
              <span className="catalog-item-text"><strong>{ship.name}</strong><small>{ship.rarity}</small></span>
              {profile.favorites.includes(ship.id) && <Heart size={15} className="catalog-heart" fill="currentColor" />}
            </button>;
          })}
          {!displayed.length && <p className="empty-catalog">Отметьте любимый корабль сердцем, чтобы он появился здесь.</p>}
        </div>
      </section>
    </div>
  </>;
}
