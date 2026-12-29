import { Router } from 'express';
import {
  MAX_DISPLAY_NAME,
  MAX_ROOM_NAME,
  normalizeRoomCode,
  type CreateRoomRequest,
  type JoinRoomRequest,
} from '@demo/shared';
import { roomStore } from '../store/RoomStore.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'collab', time: Date.now() });
});

apiRouter.get('/rooms', (_req, res) => {
  res.json({ rooms: roomStore.listRooms() });
});

apiRouter.get('/rooms/:code', (req, res) => {
  const live = roomStore.getByCode(req.params.code);
  if (!live) {
    res.status(404).json({ error: 'Room not found', code: 'ROOM_NOT_FOUND' });
    return;
  }
  res.json({
    room: live.room,
    participantCount: live.presence.size,
  });
});

apiRouter.post('/rooms', (req, res) => {
  const body = req.body as CreateRoomRequest;
  const name = (body?.name ?? '').trim().slice(0, MAX_ROOM_NAME);
  const displayName = (body?.displayName ?? '').trim().slice(0, MAX_DISPLAY_NAME);

  if (!displayName) {
    res.status(400).json({ error: 'Display name is required', code: 'INVALID_NAME' });
    return;
  }

  const room = roomStore.createRoom(name || 'Untitled room');
  const user = roomStore.createUser(displayName);
  res.status(201).json({ user, room });
});

apiRouter.post('/rooms/join', (req, res) => {
  const body = req.body as JoinRoomRequest;
  const code = normalizeRoomCode(body?.code ?? '');
  const displayName = (body?.displayName ?? '').trim().slice(0, MAX_DISPLAY_NAME);

  if (!displayName) {
    res.status(400).json({ error: 'Display name is required', code: 'INVALID_NAME' });
    return;
  }
  if (!code) {
    res.status(400).json({ error: 'Room code is required', code: 'INVALID_CODE' });
    return;
  }

  const live = roomStore.getByCode(code);
  if (!live) {
    res.status(404).json({ error: 'Room not found', code: 'ROOM_NOT_FOUND' });
    return;
  }

  const user = roomStore.createUser(displayName);
  res.json({ user, room: live.room });
});
