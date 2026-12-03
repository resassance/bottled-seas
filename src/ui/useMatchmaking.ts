import { useEffect, useRef, useState } from 'react';
import { FLEET_MAX_DECKS, FLEET_MIN_DECKS } from '../game/loadout.ts';
import { captainKey, requestMatchmaking, RoomRequestError } from '../online/client.ts';
import { validMatchmakingToken } from '../online/protocol.ts';
import type { MatchmakingPreferences, RoomSession } from '../online/protocol.ts';

type Ticket = { token: string; preferences: MatchmakingPreferences; cancelling?: boolean };
const STORAGE_KEY = 'bottled-seas.matchmaking';

function readTicket(): Ticket | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    if (typeof saved?.token !== 'string' || !validMatchmakingToken(saved.token)) return undefined;
    const { preferences } = saved;
    if (preferences?.mode === 'classic' || (preferences?.mode === 'expanded' && Number.isInteger(preferences.decks)
      && preferences.decks >= FLEET_MIN_DECKS && preferences.decks <= FLEET_MAX_DECKS)) {
      return { token: saved.token, preferences, cancelling: saved.cancelling === true };
    }
  } catch {
    return undefined;
  }
}

function saveTicket(ticket?: Ticket) {
  try {
    if (ticket) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(ticket));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}

export function useMatchmaking(onMatch: (session: RoomSession) => void) {
  const [ticket, setTicket] = useState(readTicket);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string>();
  const stopPolling = useRef<() => void>();

  useEffect(() => {
    if (!ticket) return;
    const { token } = ticket;
    const captain = ticket.cancelling ? undefined : captainKey();
    let stopped = false;
    let leaving = false;
    let timer: number;
    let controller: AbortController;

    async function poll(current: Ticket) {
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 5000);
      try {
        const view = await requestMatchmaking(current.token, current.cancelling ? undefined : current.preferences,
          controller.signal, undefined, captain);
        if (stopped) return;
        if (leaveQueue()) return;
        setOffline(false);
        setError(undefined);
        if (view.phase === 'matched') onMatch(view.session);
        if (view.phase === 'matched' || view.phase === 'cancelled') {
          changeTicket();
          return;
        }
      } catch (failure) {
        if (stopped) return;
        const code = failure instanceof RoomRequestError ? failure.code : 'unavailable';
        setOffline(code === 'unavailable');
        if (code === 'bad_request' || code === 'unauthorized' || code === 'conflict') {
          changeTicket();
          setError(code === 'conflict' ? 'Поиск уже запущен в другой вкладке или параметры изменились.'
            : 'Поиск завершился. Попробуйте начать снова.');
          return;
        }
        setError(code === 'capacity' ? 'Все комнаты заняты. Продолжаем искать.' : undefined);
      } finally {
        window.clearTimeout(timeout);
      }
      if (!stopped) timer = window.setTimeout(() => { void poll(current); }, 1000);
    }

    function stop() {
      stopped = true;
      window.clearTimeout(timer);
      controller?.abort();
    }

    function leaveQueue() {
      if (leaving || location.hash.slice(1).split('/')[0] === 'online') return leaving;
      leaving = true;
      stop();
      if (readTicket()?.token === token) saveTicket();
      void requestMatchmaking(token).catch(() => undefined);
      return true;
    }

    stopPolling.current = stop;
    window.addEventListener('hashchange', leaveQueue);
    void poll(ticket);
    return () => {
      stop();
      leaveQueue();
      window.removeEventListener('hashchange', leaveQueue);
    };
  }, [ticket, onMatch]);

  function changeTicket(next?: Ticket) {
    saveTicket(next);
    setTicket(next);
  }

  const status: 'offline' | 'searching' | 'idle' = ticket ? offline ? 'offline' : 'searching' : 'idle';
  return {
    status,
    busy: ticket?.cancelling ?? false,
    searchMode: ticket?.preferences.mode,
    searchDecks: ticket?.preferences.mode === 'expanded' ? ticket.preferences.decks : undefined,
    error,
    search: (preferences: MatchmakingPreferences) => {
      if (ticket) return;
      const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
      setError(undefined);
      setOffline(false);
      changeTicket({ token, preferences });
    },
    cancel: () => {
      if (!ticket || ticket.cancelling) return;
      stopPolling.current?.();
      setError(undefined);
      changeTicket({ ...ticket, cancelling: true });
    },
  };
}
