import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Compass, RotateCcw } from 'lucide-react';
import { captainKey, requestCaptain } from '../online/client.ts';
import type { CaptainStats } from '../online/protocol.ts';
import './captain-log.css';

type LogState = { status: 'loading' | 'unavailable' | 'error' } | { status: 'ready'; stats: CaptainStats };

export function CaptainLog() {
  const [state, setState] = useState<LogState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const key = captainKey();
    if (!key) {
      setState({ status: 'unavailable' });
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5_000);
    let active = true;
    void requestCaptain(key, controller.signal).then(
      (stats) => { if (active) setState({ status: 'ready', stats }); },
      () => { if (active) setState({ status: 'error' }); },
    ).finally(() => window.clearTimeout(timeout));

    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  return <section className="captain-log" aria-labelledby="captain-log-title">
    <header className="captain-log-heading">
      <div>
        <h1 id="captain-log-title">Журнал капитана</h1>
        <p>Результаты завершённых боёв с подбором соперника.</p>
      </div>
      <Compass aria-hidden="true" size={42} strokeWidth={1.3} />
    </header>
    {state.status === 'ready' ? <div className="captain-log-page">
      <dl className="captain-log-stats">
        <div className="captain-log-points">
          <BookOpen aria-hidden="true" size={23} strokeWidth={1.5} />
          <dt>Очки опыта</dt>
          <dd>{state.stats.points.toLocaleString('ru-RU')}</dd>
        </div>
        <div><dt>Матчи</dt><dd>{state.stats.played.toLocaleString('ru-RU')}</dd></div>
        <div><dt>Победы</dt><dd>{state.stats.wins.toLocaleString('ru-RU')}</dd></div>
        <div><dt>Поражения</dt><dd>{state.stats.losses.toLocaleString('ru-RU')}</dd></div>
      </dl>
      <p className="captain-log-note">За победу — 2 очка, за поражение — 1 очко.</p>
    </div> : <div className="captain-log-page captain-log-feedback">
      {state.status === 'loading' && <p role="status">Загружаем журнал…</p>}
      {state.status === 'unavailable' && <p role="status">Хранилище браузера недоступно. Разрешите сохранение данных сайта, чтобы открыть журнал.</p>}
      {state.status === 'error' && <>
        <p role="alert">Не удалось загрузить журнал. Проверьте подключение к серверу.</p>
        <button type="button" className="button ghost" onClick={retry}><RotateCcw aria-hidden="true" size={16} /> Попробовать снова</button>
      </>}
    </div>}
    <a className="button primary captain-log-action" href="#online">К подбору соперника <ArrowRight aria-hidden="true" size={17} /></a>
  </section>;
}
