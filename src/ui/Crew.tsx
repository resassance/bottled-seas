import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Anchor, ArrowRight, Check, Copy, Pencil, ShipWheel, Swords, UserRoundMinus, UserRoundPlus, WifiOff } from 'lucide-react';
import type { CrewCaptain, CrewCommand, CrewInvite, CrewView, OnlineMode } from '../online/protocol.ts';
import './crew.css';

type Props = {
  crew?: CrewView;
  busy: boolean;
  activeRoom: boolean;
  offline?: boolean;
  error?: string;
  onCommand: (command: CrewCommand) => void;
  onRetry: () => void;
};

function CaptainName({ captain }: { captain: CrewCaptain }) {
  return <div className="crew-captain-name">
    <strong dir="auto">{captain.name}</strong>
    <code>{captain.code}</code>
  </div>;
}

function CaptainCard({ captain, contacts, disabled, onCommand }: {
  captain: CrewCaptain; contacts: CrewCaptain[]; disabled: boolean; onCommand: Props['onCommand'];
}) {
  const [name, setName] = useState<string>();
  const [code, setCode] = useState('');
  const [copyStatus, setCopyStatus] = useState<'copied' | 'selected'>();
  const codeField = useRef<HTMLInputElement>(null);
  const requested = contacts.some((contact) => contact.code === code);
  const validCode = /^[A-F0-9]{12}$/.test(code) && code !== captain.code && !requested;

  useEffect(() => {
    if (requested) setCode('');
  }, [requested]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(captain.code);
      setCopyStatus('copied');
    } catch {
      codeField.current?.focus();
      codeField.current?.select();
      setCopyStatus('selected');
    }
  }

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || !name?.trim()) return;
    onCommand({ kind: 'name', name: name.trim() });
    setName(undefined);
  }

  function addFriend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (validCode && !disabled) onCommand({ kind: 'request', code });
  }

  return <section className="crew-panel crew-card" aria-labelledby="crew-card-heading">
    <div className="crew-title-row">
      <h2 id="crew-card-heading" dir="auto">{captain.name}</h2>
      {name === undefined && <button type="button" className="icon-button crew-icon-button" aria-label="Изменить имя"
        title="Изменить имя" onClick={() => setName(captain.name)} disabled={disabled}><Pencil size={16} aria-hidden="true" /></button>}
    </div>
    {name !== undefined && <form className="crew-name-form" onSubmit={saveName}>
      <label htmlFor="crew-display-name">Имя капитана</label>
      <input id="crew-display-name" value={name} maxLength={24} required disabled={disabled}
        onChange={(event) => setName(event.currentTarget.value)} />
      <div className="crew-actions">
        <button type="submit" className="button ghost" disabled={disabled || !name.trim()}>Сохранить имя</button>
        <button type="button" className="crew-text-action" onClick={() => setName(undefined)}>Отмена</button>
      </div>
    </form>}
    <div className="crew-code">
      <label htmlFor="crew-own-code">Ваш код капитана</label>
      <div className="crew-code-line">
        <input id="crew-own-code" className="crew-code-input" ref={codeField} value={captain.code} readOnly
          onFocus={(event) => event.currentTarget.select()} spellCheck={false} />
        <button type="button" className="icon-button crew-icon-button" aria-label="Скопировать код капитана"
          title="Скопировать код капитана" onClick={() => { void copyCode(); }}>
          {copyStatus === 'copied' ? <Check size={18} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
        </button>
      </div>
      <p className="crew-note" role="status">{copyStatus === 'copied' ? 'Код скопирован.'
        : copyStatus === 'selected' ? 'Код выделен. Скопируйте его вручную.' : 'Поделитесь кодом, чтобы друг мог отправить запрос.'}</p>
    </div>
    <form className="crew-add" onSubmit={addFriend}>
      <label htmlFor="crew-friend-code">Добавить друга по коду</label>
      <div className="crew-code-line">
        <input id="crew-friend-code" className="crew-code-input" value={code} autoComplete="off" autoCapitalize="characters"
          placeholder="12 символов" spellCheck={false} disabled={disabled} aria-invalid={code === captain.code || undefined}
          onChange={(event) => setCode(event.currentTarget.value.toUpperCase().replace(/[\s-]/g, '').slice(0, 12))} />
        <button type="submit" className="button primary" disabled={disabled || !validCode}>
          <UserRoundPlus size={17} aria-hidden="true" /> Добавить
        </button>
      </div>
      {code === captain.code && <p className="crew-note" role="status">Введите код друга.</p>}
    </form>
    <a href="#crew/showcase" className="button ghost">Моя витрина <ArrowRight size={16} aria-hidden="true" /></a>
  </section>;
}

function MatchInvites({ invites, disabled, canDuel, onCommand }: {
  invites: CrewInvite[]; disabled: boolean; canDuel: boolean; onCommand: Props['onCommand'];
}) {
  return <section className="crew-panel" aria-labelledby="crew-invites-heading">
    <h2 id="crew-invites-heading"><Swords size={17} aria-hidden="true" /> Приглашения в бой</h2>
    <ul className="crew-list crew-invites">
      {invites.map((invite) => <li key={invite.id}>
        <div className="crew-invite-description">
          <strong dir="auto">{invite.other.name}</strong>
          <p>{invite.mode === 'classic' ? 'Классический бой' : 'Расширенный бой'}</p>
          <p className="crew-note">{invite.accepted ? 'Приглашение принято' :
            invite.direction === 'in' ? 'Приглашает вас' : 'Ждём ответа'}</p>
        </div>
        <div className="crew-actions">
          {(invite.direction === 'in' || invite.accepted) && <button type="button" className="button ghost"
            disabled={!canDuel} onClick={() => onCommand({ kind: 'join', id: invite.id })}>
            {invite.accepted ? 'Войти в бой' : 'Принять бой'} <ArrowRight size={16} aria-hidden="true" />
          </button>}
          <button type="button" className="crew-text-action" disabled={disabled}
            onClick={() => onCommand({ kind: 'dismiss', id: invite.id })}>
            {invite.accepted ? 'Скрыть' : invite.direction === 'in' ? 'Отклонить бой' : 'Отменить приглашение'}
          </button>
        </div>
      </li>)}
    </ul>
  </section>;
}

function FriendRequests({ incoming, outgoing, disabled, onCommand }: {
  incoming: CrewCaptain[]; outgoing: CrewCaptain[]; disabled: boolean; onCommand: Props['onCommand'];
}) {
  return <section className="crew-panel" aria-labelledby="crew-requests-heading">
    <h2 id="crew-requests-heading">Запросы в друзья</h2>
    <ul className="crew-list">
      {incoming.map((captain) => <li key={captain.code}>
        <CaptainName captain={captain} />
        <div className="crew-actions">
          <button type="button" className="button ghost" disabled={disabled}
            onClick={() => onCommand({ kind: 'accept', code: captain.code })}>Принять запрос</button>
          <button type="button" className="crew-text-action" disabled={disabled}
            onClick={() => onCommand({ kind: 'remove', code: captain.code })}>Отклонить запрос</button>
        </div>
      </li>)}
      {outgoing.map((captain) => <li key={captain.code}>
        <CaptainName captain={captain} />
        <p className="crew-note">Ждём подтверждения</p>
        <button type="button" className="crew-text-action" disabled={disabled}
          onClick={() => onCommand({ kind: 'remove', code: captain.code })}>Отменить запрос</button>
      </li>)}
    </ul>
  </section>;
}

function FriendsList({ friends, invites, disabled, canDuel, onCommand }: {
  friends: CrewCaptain[]; invites: CrewInvite[]; disabled: boolean; canDuel: boolean; onCommand: Props['onCommand'];
}) {
  const [inviteCode, setInviteCode] = useState<string>();
  const [removeCode, setRemoveCode] = useState<string>();
  const [mode, setMode] = useState<OnlineMode>('classic');

  function invite(event: FormEvent<HTMLFormElement>, code: string) {
    event.preventDefault();
    if (!canDuel) return;
    onCommand({ kind: 'invite', code, mode });
    setInviteCode(undefined);
  }

  return <section className="crew-panel" aria-labelledby="crew-friends-heading">
    <h2 id="crew-friends-heading">Ваши друзья</h2>
    {friends.length === 0 ? <p className="crew-note">Здесь появятся друзья, когда они подтвердят запрос.</p> :
      <ul className="crew-list">
        {friends.map((captain) => {
          const hasInvite = invites.some(({ other }) => other.code === captain.code);
          return <li key={captain.code}>
            <div className="crew-friend-row">
              <CaptainName captain={captain} />
              <button type="button" className="icon-button crew-icon-button crew-remove"
                aria-label={`Удалить из друзей ${captain.name}`} title="Удалить из друзей" disabled={disabled}
                onClick={() => { setRemoveCode(captain.code); setInviteCode(undefined); }}>
                <UserRoundMinus size={17} aria-hidden="true" />
              </button>
            </div>
            {removeCode === captain.code ? <div className="crew-confirm">
              <p>Удалить из друзей?</p>
              <div className="crew-actions">
                <button type="button" className="button ghost" onClick={() => setRemoveCode(undefined)}>Оставить</button>
                <button type="button" className="crew-text-action" disabled={disabled} onClick={() => {
                  onCommand({ kind: 'remove', code: captain.code });
                  setRemoveCode(undefined);
                }}>Удалить</button>
              </div>
            </div> : inviteCode === captain.code && !hasInvite ? <form className="crew-invite-form" onSubmit={(event) => invite(event, captain.code)}>
              <label htmlFor="crew-match-mode">Правила боя</label>
              <select id="crew-match-mode" value={mode} disabled={!canDuel}
                onChange={(event) => setMode(event.currentTarget.value === 'expanded' ? 'expanded' : 'classic')}>
                <option value="classic">Классический бой</option>
                <option value="expanded">Расширенный бой</option>
              </select>
              <div className="crew-actions">
                <button type="submit" className="button primary" disabled={!canDuel}>Отправить приглашение</button>
                <button type="button" className="crew-text-action" onClick={() => setInviteCode(undefined)}>Отмена</button>
              </div>
            </form> : <div className="crew-actions">
              <a href={`#crew/profile/${captain.code}`} className="button ghost" aria-label={`Профиль ${captain.name}`}>
                Профиль <ArrowRight size={16} aria-hidden="true" />
              </a>
              <button type="button" className="button ghost" disabled={!canDuel || hasInvite} onClick={() => {
                setInviteCode(captain.code);
                setRemoveCode(undefined);
              }}><Swords size={16} aria-hidden="true" /> Пригласить в бой</button>
            </div>}
          </li>;
        })}
      </ul>}
  </section>;
}

export function Crew({ crew, busy, activeRoom, offline, error, onCommand, onRetry }: Props) {
  const disabled = busy || Boolean(offline);
  const canDuel = !disabled && !activeRoom;

  return <section className="crew-page" aria-labelledby="crew-heading">
    <header className="crew-hero">
      <h1 id="crew-heading">Друзья</h1>
      <ShipWheel size={44} strokeWidth={1.25} aria-hidden="true" />
    </header>
    {(error || offline) && <div className="crew-panel crew-feedback">
      <p role="alert">{offline && <WifiOff size={17} aria-hidden="true" />}{error ?? 'Связь с сервером прервалась.'}</p>
      {offline && <button type="button" className="button ghost" disabled={busy} onClick={onRetry}>Переподключиться</button>}
    </div>}
    {activeRoom && <div className="crew-panel crew-room-notice">
      <p>У вас уже есть комната.</p>
      <a href="#friends" className="button ghost">Открыть комнату <ArrowRight size={16} aria-hidden="true" /></a>
    </div>}
    {crew ? <>
      {crew.invites.length > 0 && <MatchInvites invites={crew.invites} disabled={disabled} canDuel={canDuel} onCommand={onCommand} />}
      {(crew.incoming.length > 0 || crew.outgoing.length > 0) && <FriendRequests incoming={crew.incoming} outgoing={crew.outgoing}
        disabled={disabled} onCommand={onCommand} />}
      <CaptainCard captain={crew.self} contacts={[...crew.friends, ...crew.outgoing]} disabled={disabled} onCommand={onCommand} />
      <FriendsList friends={crew.friends} invites={crew.invites} disabled={disabled} canDuel={canDuel} onCommand={onCommand} />
    </> : !error && !offline && <div className="crew-panel"><p role="status">Загружаем список друзей…</p></div>}
    <a href="#friends" className="crew-room-link"><Anchor size={18} aria-hidden="true" /> Игра по коду комнаты</a>
  </section>;
}
