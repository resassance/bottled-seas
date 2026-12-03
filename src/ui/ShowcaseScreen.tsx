import { useEffect, useRef, useState } from 'react';
import { captainKey, requestCrewProfile, requestCrewShowcase, RoomRequestError } from '../online/client.ts';
import type { CrewProfile, CrewShowcase } from '../online/protocol.ts';
import { useProfile } from '../profile.ts';
import type { ShipModel } from '../render/catalog.ts';
import { FriendShowcase, OwnShowcase } from './FriendShowcase.tsx';

type State = { phase: 'loading' } | { phase: 'error'; message: string } | {
  phase: 'ready'; key: string; showcase: CrewShowcase | null; profile?: CrewProfile;
};

export function ShowcaseScreen({ code }: { code?: string }) {
  const local = useProfile((store) => store.profile);
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [selected, select] = useState<ShipModel>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const action = useRef<AbortController>();

  useEffect(() => {
    const key = captainKey();
    if (!key) {
      setState({ phase: 'error', message: 'Разрешите сохранение данных сайта, чтобы открыть витрину.' });
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    let active = true;
    async function load(token: string) {
      try {
        if (code) {
          const profile = await requestCrewProfile(token, code, controller.signal);
          if (active) setState({ phase: 'ready', key: token, showcase: profile.showcase, profile });
        } else {
          const { showcase } = await requestCrewShowcase(token, undefined, controller.signal);
          if (active) setState({ phase: 'ready', key: token, showcase });
        }
      } catch (failure) {
        if (!active) return;
        const missing = failure instanceof RoomRequestError && failure.code === 'not_found';
        setState({ phase: 'error', message: missing ? 'Профиль доступен только подтверждённым друзьям.' : 'Не удалось загрузить витрину.' });
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void load(key);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
      action.current?.abort();
      action.current = undefined;
    };
  }, [attempt, code]);

  async function save(showcase: CrewShowcase | null) {
    if (state.phase !== 'ready' || action.current) return;
    const controller = new AbortController();
    action.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    setBusy(true);
    setError(undefined);
    try {
      const result = await requestCrewShowcase(state.key, showcase, controller.signal);
      if (action.current === controller) setState({ ...state, showcase: result.showcase });
    } catch {
      if (action.current === controller) setError('Не удалось сохранить витрину. Попробуйте ещё раз.');
    } finally {
      window.clearTimeout(timeout);
      if (action.current === controller) {
        action.current = undefined;
        setBusy(false);
      }
    }
  }

  if (state.phase !== 'ready') return <section className="crew-panel crew-feedback">
    <h1>{code ? 'Профиль капитана' : 'Моя витрина'}</h1>
    {state.phase === 'loading' ? <p role="status">Загружаем витрину…</p> : <>
      <p role="alert">{state.message}</p>
      <button type="button" className="button ghost" onClick={() => {
        setState({ phase: 'loading' });
        setAttempt((previous) => previous + 1);
      }}>Попробовать снова</button>
    </>}
  </section>;

  if (state.profile) return <FriendShowcase profile={state.profile} />;
  const favorite = selected ?? state.showcase?.favorite ?? local.favorites[0] ?? local.featured;
  const draft: CrewShowcase = {
    ships: local.unlocked,
    favorite: local.unlocked.includes(favorite) ? favorite : local.featured,
    biome: local.biome,
  };
  return <OwnShowcase draft={draft} shared={state.showcase} busy={busy} error={error} onFavorite={select}
    onShare={() => { void save(draft); }} onHide={() => { void save(null); }} />;
}
