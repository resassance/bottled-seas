import { useState } from 'react';
import { ArrowRight, BookOpen, Compass, ShipWheel, Swords, Telescope, Users, WifiOff } from 'lucide-react';
import type { OnlineMode } from '../online/protocol.ts';
import './matchmaking.css';

type Props = {
  status: 'idle' | 'searching' | 'offline';
  busy: boolean;
  decks: number;
  error?: string;
  searchMode?: OnlineMode;
  onSearch: (mode: OnlineMode) => void;
  onCancel: () => void;
};

const modes = [
  { id: 'classic', name: 'Классический', icon: Swords },
  { id: 'expanded', name: 'Расширенный', icon: ShipWheel },
] as const;

export function MatchmakingLobby({ status, busy, decks, error, searchMode, onSearch, onCancel }: Props) {
  const [mode, setMode] = useState<OnlineMode>('classic');
  const searching = status !== 'idle';
  const StatusIcon = status === 'offline' ? WifiOff : Telescope;
  const activeMode = modes.find(({ id }) => id === (searchMode ?? mode));

  return <section className="matchmaking-lobby" aria-labelledby="matchmaking-title">
    <header className="matchmaking-hero">
      <div className="matchmaking-coast" aria-hidden="true">
        <i className="matchmaking-cloud" />
        <i className="matchmaking-sailboat" />
      </div>
      <h1 id="matchmaking-title">Подбор<br />соперника</h1>
    </header>
    <div className="matchmaking-card">
      {searching ? <>
        <div className="matchmaking-status" role="status">
          <span className="matchmaking-emblem"><StatusIcon size={23} aria-hidden="true" /></span>
          <div>
            <h2>{status === 'offline' ? 'Восстанавливаем связь…' : busy ? 'Отменяем поиск…' : 'Ищем соперника…'}</h2>
            <p>{activeMode?.name}{activeMode?.id === 'expanded' && ` · ${decks} палуб`}</p>
            {busy && status === 'offline' && <p>Отменим поиск, когда вернётся связь.</p>}
          </div>
        </div>
        {error && <p className="matchmaking-error" role="alert">{error}</p>}
        <button type="button" className="button ghost" onClick={onCancel} disabled={busy}>Отменить поиск</button>
      </> : <>
        <fieldset className="matchmaking-modes" disabled={busy}>
          <legend>Правила боя</legend>
          {modes.map(({ id, name, icon: Icon }) => <label key={id} data-selected={id === mode || undefined}>
            <input type="radio" name="matchmaking-mode" value={id} checked={id === mode} onChange={() => setMode(id)} />
            <Icon size={18} aria-hidden="true" />
            <span>{name}<small>{id === 'classic' ? '10 кораблей' : `${decks} палуб в вашем флоте`}</small></span>
          </label>)}
        </fieldset>
        {mode === 'expanded' && <p className="matchmaking-hint"><Compass size={15} aria-hidden="true" /> У обоих будет одинаковое число палуб.</p>}
        {error && <p className="matchmaking-error" role="alert">{error}</p>}
        <button type="button" className="button primary" onClick={() => onSearch(mode)} disabled={busy}>
          Найти соперника <ArrowRight size={18} aria-hidden="true" />
        </button>
      </>}
    </div>
    {!searching && <nav className="matchmaking-links" aria-label="Сетевые разделы">
      <a href="#friends"><Users size={18} aria-hidden="true" /> Играть с другом</a>
      <a href="#crew"><ShipWheel size={18} aria-hidden="true" /> Друзья</a>
      <a href="#captain"><BookOpen size={18} aria-hidden="true" /> Журнал капитана</a>
    </nav>}
  </section>;
}
