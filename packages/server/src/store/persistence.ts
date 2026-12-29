import fs from 'node:fs/promises';
import path from 'node:path';
import type { CanvasObject, ChatMessage, DocumentState, RoomMeta } from '@demo/shared';
import { config } from '../config.js';

export interface PersistedRoom {
  room: RoomMeta;
  objects: CanvasObject[];
  document: DocumentState;
  chat: ChatMessage[];
}

interface StoreFile {
  rooms: PersistedRoom[];
}

const FILE_NAME = 'rooms.json';

function storePath(): string {
  return path.join(config.dataDir, FILE_NAME);
}

export async function ensureDataDir(): Promise<void> {
  await fs.mkdir(config.dataDir, { recursive: true });
}

export async function loadRooms(): Promise<PersistedRoom[]> {
  await ensureDataDir();
  try {
    const raw = await fs.readFile(storePath(), 'utf8');
    const parsed = JSON.parse(raw) as StoreFile;
    return Array.isArray(parsed.rooms) ? parsed.rooms : [];
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err.code === 'ENOENT') {
      return [];
    }
    console.error('Failed to load rooms from disk', error);
    return [];
  }
}

export async function saveRooms(rooms: PersistedRoom[]): Promise<void> {
  await ensureDataDir();
  const payload: StoreFile = { rooms };
  const tmp = `${storePath()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(payload, null, 2), 'utf8');
  await fs.rename(tmp, storePath());
}
