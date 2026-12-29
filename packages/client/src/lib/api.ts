import type { RoomMeta, RoomSummary, SessionResponse } from '@demo/shared';
import { API_URL } from './config';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export function listRooms(): Promise<{ rooms: RoomSummary[] }> {
  return request('/api/rooms');
}

export function lookupRoom(code: string): Promise<{ room: RoomMeta; participantCount: number }> {
  return request(`/api/rooms/${encodeURIComponent(code)}`);
}

export function createRoom(name: string, displayName: string): Promise<SessionResponse> {
  return request('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({ name, displayName }),
  });
}

export function joinRoom(code: string, displayName: string): Promise<SessionResponse> {
  return request('/api/rooms/join', {
    method: 'POST',
    body: JSON.stringify({ code, displayName }),
  });
}
