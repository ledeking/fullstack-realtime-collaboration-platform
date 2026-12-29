import type { RoomMeta, UserIdentity } from '@demo/shared';

const KEY = 'collab.session';
const NAME_KEY = 'collab.displayName';

export interface Session {
  user: UserIdentity;
  room: RoomMeta;
}

export function saveSession(session: Session): void {
  sessionStorage.setItem(KEY, JSON.stringify(session));
  localStorage.setItem(NAME_KEY, session.user.displayName);
}

export function loadSession(): Session | null {
  const raw = sessionStorage.getItem(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  sessionStorage.removeItem(KEY);
}

export function loadDisplayName(): string {
  return localStorage.getItem(NAME_KEY) ?? '';
}
