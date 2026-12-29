import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value : fallback;
}

export const config = {
  port: intEnv('PORT', 4000),
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  dataDir: path.resolve(process.cwd(), process.env.DATA_DIR ?? './data'),
  roomIdleTtlMs: intEnv('ROOM_IDLE_TTL_MS', 86_400_000),
  presenceTimeoutMs: intEnv('PRESENCE_TIMEOUT_MS', 15_000),
  persistDebounceMs: 400,
};
