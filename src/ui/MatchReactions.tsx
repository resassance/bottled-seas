import { useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ChevronDown, Compass, Crosshair, Eye, EyeOff, Flag, Heart, MessageCircle } from 'lucide-react';
import type { ReactionKind, RoomView } from '../online/protocol.ts';
import './match-reactions.css';

const OPTIONS = {
  greeting: { label: 'Попутного ветра!', Icon: Compass },
  'nice-shot': { label: 'Меткий ход!', Icon: Crosshair },
  'good-game': { label: 'Хороший бой!', Icon: Flag },
  thanks: { label: 'Спасибо!', Icon: Heart },
} satisfies Record<ReactionKind, { label: string; Icon: typeof Compass }>;

export function MatchReactions({ reactions, canSend, onSend }: {
  reactions: NonNullable<RoomView['reactions']>;
  canSend: boolean;
  onSend: (reaction: ReactionKind) => void;
}) {
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const optionsId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const peer = muted ? undefined : reactions.peer;
  const self = reactions.self;

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function dismiss(event: KeyboardEvent<HTMLDivElement>) {
    if (!open || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }

  return <div className="match-reactions" onKeyDown={dismiss}>
    <div className="match-reactions-line">
      <button type="button" className="button ghost match-reactions-trigger" ref={trigger}
        aria-expanded={open} aria-controls={optionsId} onClick={() => setOpen(!open)}>
        <MessageCircle size={16} aria-hidden="true" /> Реакции <ChevronDown size={14} aria-hidden="true" />
      </button>
      <div className="match-reactions-feed">
        <div className="match-reaction-incoming" role="status" aria-atomic="true">
          {peer && <span key={peer.id}><strong>Соперник</strong> {OPTIONS[peer.kind].label}</span>}
        </div>
        <div className="match-reaction-outgoing" role="status" aria-atomic="true">
          {self && <span key={self.id}><strong>Вы</strong> {OPTIONS[self.kind].label}</span>}
        </div>
      </div>
    </div>
    <div id={optionsId} className="match-reactions-menu" hidden={!open}>
      <div className="match-reactions-options" role="group" aria-label="Быстрые реакции">
        {(Object.keys(OPTIONS) as ReactionKind[]).map((kind) => {
          const { Icon, label } = OPTIONS[kind];
          return <button key={kind} type="button" className="button ghost" disabled={!canSend || !reactions.canSend}
            onClick={() => { onSend(kind); close(); }}>
            <Icon size={17} aria-hidden="true" /> {label}
          </button>;
        })}
      </div>
      <button type="button" className="button ghost match-reactions-mute" aria-pressed={muted}
        onClick={() => setMuted(!muted)}>
        {muted ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        Скрывать реакции соперника
      </button>
    </div>
  </div>;
}
