import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Anchor, ArrowRight, Check, Compass, Copy, Link, LogOut, RadioTower, ShipWheel, Swords, WifiOff,
} from 'lucide-react';
import { roomCode, validRoomCode, type OnlineMode, type ReactionKind, type RoomView } from '../online/protocol.ts';
import { MatchReactions } from './MatchReactions.tsx';
import './friends.css';

type Connection = 'connecting' | 'online' | 'offline';

type Props = {
  inviteCode?: string;
  room?: RoomView;
  restoring?: boolean;
  connection: Connection;
  busy: boolean;
  error?: string;
  onCreate: (mode: OnlineMode) => void;
  onJoin: (code: string) => void;
  onLeave: () => void;
  onRetry: () => void;
  onReaction: (reaction: ReactionKind) => void;
  children?: ReactNode;
};

type CopyResult = { kind: 'code' | 'link'; manual?: string };

const modes = [
  { id: 'classic', name: 'Классический', icon: Swords },
  { id: 'expanded', name: 'Расширенный', icon: Compass },
] as const;

const phases = {
  waiting: 'Ожидание', placement: 'Расстановка', battle: 'Бой', finished: 'Матч завершён', closed: 'Закрыта',
} as const;

async function writeClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return legacyCopy(text);
    }
  }
  return legacyCopy(text);
}

function legacyCopy(text: string): boolean {
  const active = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.className = 'friends-clipboard-temp';
  document.body.append(field);
  field.select();
  field.setSelectionRange(0, text.length);
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    if (active instanceof HTMLElement) active.focus({ preventScroll: true });
  }
}

function ConnectionNotice({ connection, busy, onRetry, active }: {
  connection: Connection; busy: boolean; onRetry: () => void; active?: boolean;
}) {
  if (connection === 'online') return null;
  const Icon = connection === 'offline' ? WifiOff : RadioTower;
  return <div className="friends-connection" data-offline={connection === 'offline' || undefined}>
    <p role="status"><Icon size={17} aria-hidden="true" /> {connection === 'connecting'
      ? active ? 'Подключаемся к комнате…' : 'Подключаемся к серверу…'
      : active ? 'Связь с комнатой прервалась.' : 'Нет связи с сервером.'}</p>
    {connection === 'offline' && <button type="button" className="button ghost" onClick={onRetry} disabled={busy}>
      Переподключиться
    </button>}
  </div>;
}

function LobbyEntrance({ inviteCode, connection, busy, error, onCreate, onJoin, onRetry }:
  Pick<Props, 'inviteCode' | 'connection' | 'busy' | 'error' | 'onCreate' | 'onJoin' | 'onRetry'>) {
  const [mode, setMode] = useState<OnlineMode>('classic');
  const [code, setCode] = useState(() => roomCode(inviteCode ?? ''));
  const [invalid, setInvalid] = useState(false);
  const disabled = busy || connection !== 'online';

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const entered = roomCode(code);
    if (validRoomCode(entered)) onJoin(entered);
    else setInvalid(true);
  }

  return <section className="friends-lobby" aria-labelledby="friends-title">
    <header className="friends-hero">
      <div className="friends-scene" aria-hidden="true"><i /><i /><i /></div>
      <div className="friends-hero-copy">
        <h1 id="friends-title">Игра с другом</h1>
        <p>Приватный матч для двух капитанов.</p>
      </div>
    </header>
    <ConnectionNotice connection={connection} busy={busy} onRetry={onRetry} />
    {error && <p className="friends-error" role="alert">{error}</p>}
    <section className="friends-panel" aria-labelledby="friends-create-title">
      <div className="friends-panel-heading"><Anchor size={20} aria-hidden="true" /><h2 id="friends-create-title">Новая комната</h2></div>
      <fieldset className="friends-modes" disabled={disabled}>
        <legend>Правила боя</legend>
        {modes.map(({ id, name, icon: Icon }) => <label key={id} data-selected={id === mode || undefined}>
          <input type="radio" name="friends-mode" value={id} checked={id === mode} onChange={() => setMode(id)} />
          <Icon size={17} aria-hidden="true" /> {name}
        </label>)}
      </fieldset>
      <button type="button" className="button primary friends-create" onClick={() => onCreate(mode)} disabled={disabled}>
        Создать комнату <ArrowRight size={17} aria-hidden="true" />
      </button>
    </section>
    <form className="friends-panel" aria-labelledby="friends-join-title" onSubmit={join} noValidate>
      <div className="friends-panel-heading"><ShipWheel size={20} aria-hidden="true" /><h2 id="friends-join-title">Войти по коду</h2></div>
      <label htmlFor="friends-join-code" className="friends-label">Код комнаты</label>
      <div className="friends-join-row">
        <input id="friends-join-code" type="text" value={code} placeholder="AB12CD" maxLength={6}
          inputMode="text" autoCapitalize="characters" autoComplete="off" spellCheck={false}
          aria-invalid={invalid || undefined} aria-describedby="friends-code-hint" disabled={disabled}
          onChange={(event) => { setCode(event.currentTarget.value.toUpperCase()); setInvalid(false); }} />
        <button type="submit" className="button ghost" disabled={disabled}>Войти <ArrowRight size={16} aria-hidden="true" /></button>
      </div>
      <p id="friends-code-hint" className={invalid ? 'friends-code-error' : 'friends-code-hint'} aria-live="polite">
        {invalid ? 'Проверьте код. Нужны шесть латинских букв или цифр.' : 'Шесть латинских букв или цифр.'}
      </p>
    </form>
    {busy && <p className="friends-busy" role="status">Подключаемся к комнате…</p>}
    <a className="button ghost" href="#crew">Список друзей <ArrowRight size={16} aria-hidden="true" /></a>
    <a className="button ghost" href="#online">Подобрать соперника <ArrowRight size={16} aria-hidden="true" /></a>
  </section>;
}

function ActiveRoom({ room, connection, busy, error, onLeave, onRetry, onReaction, children }:
  Pick<Props, 'connection' | 'busy' | 'error' | 'onLeave' | 'onRetry' | 'onReaction' | 'children'> & { room: RoomView }) {
  const leaveDialog = useRef<HTMLDialogElement>(null);
  const [copy, setCopy] = useState<CopyResult>();
  const mode = modes.find(({ id }) => id === room.mode)?.name;
  const peer = room.peer;
  const peerText = !peer ? 'Ждём соперника' : !peer.connected ? 'Соперник отключился'
    : room.phase === 'placement' ? peer.ready ? 'Соперник готов' : 'Соперник расставляет флот'
    : 'Соперник на связи';

  async function copyRoom(kind: CopyResult['kind']) {
    const invitation = new URL(location.href);
    invitation.search = '';
    invitation.hash = `friends/${room.code}`;
    const value = kind === 'code' ? room.code : invitation.href;
    setCopy(await writeClipboard(value) ? { kind } : { kind, manual: value });
  }

  return <section className="friends-active" aria-label={room.matchmaking ? 'Сетевой матч' : 'Приватная комната'}>
    <header className="friends-masthead">
      <div className="friends-room-top">
        <div className="friends-room-title">
          <p>{mode} · {phases[room.phase]}{room.round > 1 && ` · Раунд ${room.round}`}</p>
          <h1>{room.matchmaking ? 'Сетевой матч' : <><span>Код комнаты</span> <code>{room.code}</code></>}</h1>
        </div>
        <div className="friends-room-actions">
          {!room.matchmaking && <><button type="button" className="icon-button" aria-label="Скопировать код" title="Скопировать код" onClick={() => void copyRoom('code')}>
            {copy?.kind === 'code' && !copy.manual ? <Check size={19} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
          </button>
          <button type="button" className="icon-button" aria-label="Скопировать приглашение" title="Скопировать приглашение" onClick={() => void copyRoom('link')}>
            {copy?.kind === 'link' && !copy.manual ? <Check size={19} aria-hidden="true" /> : <Link size={18} aria-hidden="true" />}
          </button></>}
          <button type="button" className="icon-button friends-leave" aria-label="Выйти из комнаты" title="Выйти из комнаты"
            onClick={() => leaveDialog.current?.showModal()} disabled={busy}>
            <LogOut size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="friends-presence" aria-live="polite">
        {room.phase === 'placement' && <span data-ready={room.self.ready || undefined}>{room.self.ready ? 'Ваш флот готов' : 'Вы расставляете флот'}</span>}
        <span data-ready={peer?.connected && (room.phase !== 'placement' || peer.ready) || undefined}>{peerText}</span>
      </div>
      {copy?.manual ? <label className="friends-copy-field">
        <span>Скопируйте {copy.kind === 'code' ? 'код' : 'ссылку'} вручную</span>
        <input type="text" value={copy.manual} readOnly onFocus={(event) => event.currentTarget.select()} />
      </label> : <span className="friends-visually-hidden" role="status">
        {copy?.kind === 'code' ? 'Код скопирован.' : copy?.kind === 'link' ? 'Приглашение скопировано.' : ''}
      </span>}
    </header>
    <ConnectionNotice connection={connection} busy={busy} onRetry={onRetry} active />
    {error && <p className="friends-error" role="alert">{error}</p>}
    {room.reactions && <MatchReactions reactions={room.reactions}
      canSend={connection === 'online' && !busy && room.reactions.canSend} onSend={onReaction} />}
    {children}
    <dialog className="friends-leave-dialog" ref={leaveDialog} aria-labelledby="friends-leave-title">
      <h2 id="friends-leave-title">Выйти из комнаты?</h2>
      <p>{connection !== 'online' ? 'Вы покинете комнату на этом устройстве.' : room.phase === 'battle' ? 'Выход завершит матч и закроет комнату для обоих игроков.' : 'Комната закроется для обоих игроков.'}</p>
      <div>
        <button type="button" className="button ghost" onClick={() => leaveDialog.current?.close()} autoFocus>Остаться</button>
        <button type="button" className="button primary" onClick={() => { leaveDialog.current?.close(); onLeave(); }}>Выйти</button>
      </div>
    </dialog>
  </section>;
}

export function FriendsLobby(props: Props) {
  const { room, restoring, inviteCode, connection, busy, error, onLeave, onRetry } = props;
  if (room?.phase === 'closed') return <section className="friends-panel friends-exit">
    <h1>Комната закрыта</h1>
    {error && <p className="friends-error" role="alert">{error}</p>}
    <button type="button" className="button primary" onClick={onLeave} disabled={busy}>К меню</button>
  </section>;
  if (room) return <ActiveRoom key={room.code} {...props} room={room} />;
  if (restoring) return <section className="friends-panel friends-exit">
    <h1>Возвращение в комнату</h1>
    <ConnectionNotice connection={connection} busy={busy} onRetry={onRetry} active />
    {error && <p className="friends-error" role="alert">{error}</p>}
    {(connection === 'offline' || error) && <button type="button" className="button ghost" onClick={onLeave} disabled={busy}>К меню</button>}
  </section>;
  return <LobbyEntrance key={inviteCode ?? ''} {...props} />;
}
