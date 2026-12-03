import { useEffect, useRef, useState } from 'react';
import { captainKey, requestCrew, RoomRequestError } from '../online/client.ts';
import type { CrewCommand, CrewView } from '../online/protocol.ts';
import { Crew } from './Crew.tsx';
import { useRoom } from './useRoom.ts';

function notice(error: unknown, command: CrewCommand) {
  const code = error instanceof RoomRequestError ? error.code : 'unavailable';
  if (code === 'not_found') return command.kind === 'request' ? 'Капитан с таким кодом не найден.' : 'Этот запрос или приглашение уже недоступны.';
  if (code === 'capacity') return 'Достигнут лимит друзей или приглашений.';
  if (code === 'conflict') return command.kind === 'request' ? 'У вас уже есть запрос от этого капитана.' : 'Приглашение ещё не готово к входу.';
  if (code === 'bad_request') return command.kind === 'name' ? 'Введите имя от 1 до 24 символов.' : 'Проверьте код капитана.';
  return 'Не удалось выполнить действие. Попробуйте ещё раз.';
}

export function CrewScreen() {
  const [crew, setCrew] = useState<CrewView>();
  const [key, setKey] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const pending = useRef<AbortController>();
  const sequence = useRef(0);
  const room = useRoom();
  const activeRoom = room.restoring || Boolean(room.room && room.room.phase !== 'closed');

  useEffect(() => () => pending.current?.abort(), []);

  useEffect(() => {
    const token = captainKey();
    setKey(token);
    if (!token) {
      setError('Чтобы пользоваться списком друзей, разрешите сохранение данных сайта в браузере.');
      return;
    }

    let opened = false;
    let stopped = false;
    let timer: number;
    let controller: AbortController;

    async function poll(captain: string) {
      try {
        if (pending.current) return;
        const revision = sequence.current;
        controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 5000);
        try {
          const result = await requestCrew(captain, opened ? undefined : { kind: 'open' }, controller.signal);
          if (stopped || sequence.current !== revision) return;
          opened = true;
          setCrew(result.crew);
          setOffline(false);
        } catch (failure) {
          if (stopped || sequence.current !== revision) return;
          if (failure instanceof RoomRequestError && failure.code === 'not_found') opened = false;
          setOffline(true);
        } finally {
          window.clearTimeout(timeout);
        }
      } finally {
        if (!stopped) timer = window.setTimeout(() => { void poll(captain); }, 2000);
      }
    }

    void poll(token);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, [attempt]);

  async function command(input: CrewCommand) {
    if (!key || pending.current || (activeRoom && (input.kind === 'join' || input.kind === 'invite'))) return;
    const controller = new AbortController();
    pending.current = controller;
    sequence.current++;
    setBusy(true);
    setError(undefined);
    const timeout = window.setTimeout(() => controller.abort(), 5000);

    try {
      const result = await requestCrew(key, input, controller.signal);
      if (location.hash !== '#crew' || controller.signal.aborted) return;
      setCrew(result.crew);
      setOffline(false);
      if (result.session) {
        room.acceptSession(result.session);
        location.hash = 'friends';
      }
    } catch (failure) {
      if (location.hash === '#crew') setError(notice(failure, input));
    } finally {
      window.clearTimeout(timeout);
      pending.current = undefined;
      if (location.hash === '#crew') setBusy(false);
    }
  }

  return <Crew crew={crew} busy={busy} activeRoom={activeRoom} offline={offline} error={error}
    onCommand={(input) => { void command(input); }} onRetry={() => {
      setError(undefined);
      setAttempt((previous) => previous + 1);
    }} />;
}
