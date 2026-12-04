import { ArrowRight, Check, ClipboardList, Shell, Swords } from 'lucide-react';
import type { assignmentsView } from '../game/assignments.ts';
import './assignments.css';

export function Assignments({ entries, unclaimed, claimed, busy, onClaim }: {
  entries: ReturnType<typeof assignmentsView>; unclaimed: number; claimed: number; busy: boolean; onClaim: () => void;
}) {
  return <section className="assignments" aria-labelledby="assignments-title">
    <header className="assignments-hero">
      <div>
        <h1 id="assignments-title">Поручения</h1>
        <p>Засчитываются бои с ботом, кампания, экспедиции и события.</p>
      </div>
      <ClipboardList size={40} strokeWidth={1.3} aria-hidden="true" />
    </header>
    {entries.map(({ id, title, description, count, goal, bonus }) => <article className="assignment-card" key={id}>
      <div className="assignment-heading">
        <div>
          <p>{id === 'daily' ? 'Ежедневное' : 'Еженедельное'}</p>
          <h2>{title}</h2>
        </div>
        <span className="assignment-bonus"><Shell size={16} aria-hidden="true" /> +{bonus}</span>
      </div>
      <p>{description}</p>
      <div className="assignment-progress">
        <progress aria-label={title} value={count} max={goal} />
        {count === goal ? <span><Check size={14} aria-hidden="true" /> Выполнено</span> : <span aria-hidden="true">{count} из {goal}</span>}
      </div>
    </article>)}
    {(unclaimed > 0 || claimed > 0) && <div className="assignment-claim">
      {unclaimed > 0 && <>
        <p><Shell size={19} aria-hidden="true" /> <strong>{unclaimed.toLocaleString('ru-RU')}</strong> жемчужин к получению</p>
        <button type="button" className="button primary" onClick={onClaim} disabled={busy}>
          Забрать награды <ArrowRight size={17} aria-hidden="true" />
        </button>
      </>}
      {claimed > 0 && <p role="status">Получено {claimed.toLocaleString('ru-RU')} жемчужин.</p>}
    </div>}
    <a href="#battle" className="button ghost assignment-sail"><Swords size={17} aria-hidden="true" /> К боям</a>
  </section>;
}
