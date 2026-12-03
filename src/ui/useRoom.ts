import { useCallback, useEffect, useRef, useState } from 'react';
import { requestRoom } from '../online/client.ts';
import type { RoomRequestError } from '../online/client.ts';
import { roomCode, validRoomCode } from '../online/protocol.ts';
import type { OnlineMode, RoomCommand, RoomCredentials, RoomSession, RoomView } from '../online/protocol.ts';

const STORAGE_KEY = 'bottled-seas.room';
const POLL_MS = 1000;

function savedCredentials(): RoomCredentials | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (typeof saved?.code === 'string' && validRoomCode(saved.code) && typeof saved.token === 'string') {
      return { code: saved.code, token: saved.token };
    }
  } catch {
    return undefined;
  }
}

function saveCredentials(credentials?: RoomCredentials) {
  try {
    if (credentials) localStorage.setItem(STORAGE_KEY, JSON.stringify(credentials));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}

function forgetCredentials(credentials: RoomCredentials) {
  const saved = savedCredentials();
  if (saved?.code === credentials.code && saved.token === credentials.token) saveCredentials();
}

function sameView(previous: RoomView | undefined, next: RoomView) {
  return previous?.revision === next.revision && previous.peer?.connected === next.peer?.connected
    && previous.reactions?.canSend === next.reactions?.canSend
    && previous.reactions?.self?.id === next.reactions?.self?.id
    && previous.reactions?.peer?.id === next.reactions?.peer?.id;
}

export function useRoom() {
  const [credentials, setCredentials] = useState(savedCredentials);
  const [room, setRoom] = useState<RoomView>();
  const [connection, setConnection] = useState<'connecting' | 'online' | 'offline'>(credentials ? 'connecting' : 'online');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RoomRequestError>();
  const [retry, setRetry] = useState(0);
  const closed = room?.phase === 'closed';
  const mounted = useRef(false);
  const busyRef = useRef(false);
  const commandSerial = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function reset() {
    if (credentials) forgetCredentials(credentials);
    setRoom(undefined);
    setCredentials(undefined);
    setConnection('online');
  }

  useEffect(() => {
    if (!credentials || closed) return;
    const { code, token } = credentials;
    let stopped = false;
    let timer: number;
    let controller: AbortController;

    async function poll() {
      try {
        if (busyRef.current) return;
        controller = new AbortController();
        const serial = commandSerial.current;
        const timeout = window.setTimeout(() => controller.abort(), 5000);
        try {
          const view = await requestRoom<RoomView>(code, undefined, token, controller.signal);
          if (stopped || serial !== commandSerial.current) return;
          setRoom((current) => sameView(current, view) ? current : view);
          setConnection('online');
          setError((current) => (current?.code === 'peer_offline' && view.peer?.connected)
            || (current?.code === 'reaction_cooldown' && view.reactions?.canSend) ? undefined : current);
          if (view.phase === 'closed') return;
        } catch (failure) {
          if (stopped || serial !== commandSerial.current) return;
          const problem = failure as RoomRequestError;
          if (problem.code === 'not_found' || problem.code === 'unauthorized') {
            reset();
            setError(problem);
            return;
          }
          setConnection('offline');
        } finally {
          window.clearTimeout(timeout);
        }
      } finally {
        if (!stopped) timer = window.setTimeout(poll, POLL_MS);
      }
    }

    function resume() {
      if (document.visibilityState === 'visible') setRetry((value) => value + 1);
    }

    void poll();
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      controller?.abort();
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [credentials, retry, closed]);

  async function perform(task: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    commandSerial.current += 1;
    setBusy(true);
    setError(undefined);
    try {
      await task();
      if (mounted.current) setConnection('online');
    } catch (failure) {
      if (!mounted.current) return;
      const problem = failure as RoomRequestError;
      if ((problem.code === 'not_found' || problem.code === 'unauthorized') && credentials) reset();
      if (problem.code === 'unavailable') setConnection('offline');
      setError(problem);
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function enter(path: string, body: { code: string } | { mode: OnlineMode }) {
    if (credentials) return;
    void perform(async () => {
      acceptSession(await requestRoom<RoomSession>(path, body));
    });
  }

  const acceptSession = useCallback(({ code, token, room: view }: RoomSession) => {
    if (!mounted.current) return;
    const next = { code, token };
    saveCredentials(next);
    setRoom(view);
    setCredentials(next);
    setError(undefined);
    setConnection('online');
  }, []);

  return {
    room, connection, busy, acceptSession, error: error?.message, restoring: Boolean(credentials && !room),
    onCreate: (mode: OnlineMode) => enter('', { mode }),
    onJoin: (code: string) => enter('join', { code: roomCode(code) }),
    onRetry: () => {
      if (!credentials) {
        setConnection('online');
        setError(undefined);
        return;
      }
      setConnection('connecting');
      setRetry((value) => value + 1);
    },
    onLeave: () => {
      if (busyRef.current) return;
      if (credentials && connection === 'online' && room?.phase !== 'closed') {
        void perform(async () => {
          await requestRoom<RoomView>(credentials.code, { kind: 'leave' }, credentials.token);
          if (mounted.current) reset();
          else forgetCredentials(credentials);
        });
      } else {
        reset();
        setError(undefined);
      }
      if (location.hash.startsWith('#friends/')) location.hash = 'friends';
    },
    send: (command: RoomCommand) => {
      if (!credentials || connection !== 'online') return;
      void perform(async () => {
        const view = await requestRoom<RoomView>(credentials.code, command, credentials.token);
        if (mounted.current) setRoom(view);
      });
    },
  };
}
