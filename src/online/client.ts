import { validCaptainKey } from './protocol.ts';
import type { CaptainStats, CrewCommand, CrewProfile, CrewResponse, CrewShowcase, MatchmakingPreferences, MatchmakingView, OnlineMode, RoomCommand, RoomErrorCode } from './protocol.ts';

const MESSAGES: Record<RoomErrorCode, string> = {
  bad_request: 'Проверьте код комнаты.',
  not_found: 'Эта комната уже закрыта или срок приглашения истёк.',
  full: 'В комнате уже два игрока.',
  unauthorized: 'Место в этой комнате больше недоступно.',
  conflict: 'Комната обновилась. Попробуйте ещё раз.',
  invalid_fleet: 'Проверьте состав и расстановку флота.',
  deck_mismatch: 'У обоих игроков должно быть одинаковое число палуб.',
  peer_offline: 'Ход продолжится, когда друг вернётся.',
  invalid_action: 'Этот ход сейчас недоступен.',
  reaction_cooldown: 'Подождите немного перед следующей реакцией.',
  capacity: 'Сейчас все комнаты заняты. Попробуйте позже.',
  unavailable: 'Сервер недоступен. Попробуйте подключиться снова.',
};

export class RoomRequestError extends Error {
  readonly code: RoomErrorCode;

  constructor(code: RoomErrorCode) {
    super(MESSAGES[code]);
    this.code = code;
  }
}

type Body = RoomCommand | { mode: OnlineMode } | { code: string };

export function requestRoom<T>(path: string, body?: Body, token?: string, signal?: AbortSignal, transport = fetch): Promise<T> {
  return request(path ? `/api/rooms/${path}` : '/api/rooms', body, token, signal, transport);
}

export function captainKey(): string | undefined {
  const storageKey = 'bottled-seas.captain';
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved && validCaptainKey(saved)) return saved;
    const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(storageKey, key);
    return key;
  } catch {
    return undefined;
  }
}

export function requestCaptain(token: string, signal?: AbortSignal, transport = fetch): Promise<CaptainStats> {
  return request('/api/captain', undefined, token, signal, transport);
}

export function requestCrew(token: string, command?: CrewCommand, signal?: AbortSignal): Promise<CrewResponse> {
  return request('/api/crew', command, token, signal, fetch);
}

export function requestCrewProfile(token: string, code: string, signal?: AbortSignal): Promise<CrewProfile> {
  return request('/api/crew/profile/' + encodeURIComponent(code), undefined, token, signal, fetch);
}

export function requestCrewShowcase(token: string, showcase?: CrewShowcase | null, signal?: AbortSignal): Promise<{ showcase: CrewShowcase | null }> {
  return request('/api/crew/showcase', showcase === undefined ? undefined : { showcase }, token, signal, fetch);
}

export function requestMatchmaking(token: string, preferences?: MatchmakingPreferences, signal?: AbortSignal, transport = fetch, captain?: string) {
  return request<MatchmakingView>(preferences ? '/api/matchmaking' : '/api/matchmaking/cancel', preferences ?? {}, token, signal, transport,
    preferences && captain ? { 'X-Captain-Key': captain } : undefined);
}

async function request<T>(path: string, body: object | undefined, token: string | undefined,
  signal: AbortSignal | undefined, transport: typeof fetch, extraHeaders?: Record<string, string>): Promise<T> {
  const headers = new Headers({ Accept: 'application/json', ...extraHeaders });
  if (body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  try {
    const response = await transport(path, {
      method: body ? 'POST' : 'GET', headers, cache: 'no-store', redirect: 'error',
      body: body ? JSON.stringify(body) : undefined, signal: signal ?? AbortSignal.timeout(5000),
    });
    const data = await response.json();
    if (!response.ok) {
      const { error } = data ?? {};
      throw new RoomRequestError(typeof error === 'string' && Object.hasOwn(MESSAGES, error)
        ? error as RoomErrorCode : 'unavailable');
    }
    if (!data || typeof data !== 'object') throw new RoomRequestError('unavailable');
    return data as T;
  } catch (error) {
    throw error instanceof RoomRequestError ? error : new RoomRequestError('unavailable');
  }
}
