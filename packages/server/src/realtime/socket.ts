import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import {
  ClientEvents,
  ServerEvents,
  type CanvasOp,
  type ChatSendPayload,
  type CursorPayload,
  type JoinRoomPayload,
  type SelectionPayload,
  type TextOp,
  type ToolPayload,
  type TypingPayload,
  type UserIdentity,
  type ViewPayload,
} from '@demo/shared';
import { config } from '../config.js';
import { roomStore } from '../store/RoomStore.js';

interface SocketData {
  roomId?: string;
  user?: UserIdentity;
}

export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: config.clientOrigin,
      methods: ['GET', 'POST'],
    },
    pingInterval: 8000,
    pingTimeout: 12000,
  });

  io.on('connection', (socket: Socket) => {
    const data = socket.data as SocketData;

    socket.on(ClientEvents.JOIN_ROOM, (payload: JoinRoomPayload, ack?: (value: unknown) => void) => {
      try {
        if (!payload?.roomId || !payload?.user?.id) {
          ack?.({ ok: false, error: 'Invalid join payload' });
          return;
        }

        const live = roomStore.getById(payload.roomId);
        if (!live) {
          ack?.({ ok: false, error: 'Room not found' });
          socket.emit(ServerEvents.ERROR, { message: 'Room not found', code: 'ROOM_NOT_FOUND' });
          return;
        }

        if (data.roomId && data.user) {
          leaveCurrentRoom(io, socket, data);
        }

        data.roomId = payload.roomId;
        data.user = payload.user;
        socket.join(payload.roomId);

        const presence = roomStore.attachSocket(payload.roomId, payload.user, socket.id);
        const snapshot = roomStore.snapshot(payload.roomId);

        socket.to(payload.roomId).emit(ServerEvents.PRESENCE_JOIN, presence);
        io.to(payload.roomId).emit(ServerEvents.PRESENCE_SYNC, snapshot?.presence ?? []);
        ack?.({ ok: true, snapshot });
        socket.emit(ServerEvents.SNAPSHOT, snapshot);
      } catch (error) {
        console.error('join failed', error);
        ack?.({ ok: false, error: 'Join failed' });
      }
    });

    socket.on(ClientEvents.REQUEST_SNAPSHOT, (_payload: unknown, ack?: (value: unknown) => void) => {
      if (!data.roomId) {
        ack?.({ ok: false, error: 'Not in a room' });
        return;
      }
      ack?.({ ok: true, snapshot: roomStore.snapshot(data.roomId) });
    });

    socket.on(ClientEvents.HEARTBEAT, () => {
      if (!data.roomId || !data.user) return;
      roomStore.touchPresence(data.roomId, data.user.id, {});
    });

    socket.on(ClientEvents.CURSOR, (payload: CursorPayload) => {
      if (!data.roomId || !data.user) return;
      const presence = roomStore.touchPresence(data.roomId, data.user.id, {
        cursor: payload?.cursor ?? null,
      });
      if (presence) {
        socket.to(data.roomId).emit(ServerEvents.PRESENCE_UPDATE, presence);
      }
    });

    socket.on(ClientEvents.TOOL, (payload: ToolPayload) => {
      if (!data.roomId || !data.user || !payload?.tool) return;
      const presence = roomStore.touchPresence(data.roomId, data.user.id, { tool: payload.tool });
      if (presence) {
        socket.to(data.roomId).emit(ServerEvents.PRESENCE_UPDATE, presence);
      }
    });

    socket.on(ClientEvents.VIEW, (payload: ViewPayload) => {
      if (!data.roomId || !data.user || !payload?.view) return;
      const presence = roomStore.touchPresence(data.roomId, data.user.id, { view: payload.view });
      if (presence) {
        socket.to(data.roomId).emit(ServerEvents.PRESENCE_UPDATE, presence);
      }
    });

    socket.on(ClientEvents.TYPING, (payload: TypingPayload) => {
      if (!data.roomId || !data.user) return;
      const presence = roomStore.touchPresence(data.roomId, data.user.id, {
        typing: Boolean(payload?.typing),
      });
      if (presence) {
        socket.to(data.roomId).emit(ServerEvents.PRESENCE_UPDATE, presence);
      }
    });

    socket.on(ClientEvents.SELECTION, (payload: SelectionPayload) => {
      if (!data.roomId || !data.user) return;
      const presence = roomStore.touchPresence(data.roomId, data.user.id, {
        selection: payload?.objectId ? { objectId: payload.objectId } : null,
      });
      if (presence) {
        socket.to(data.roomId).emit(ServerEvents.PRESENCE_UPDATE, presence);
      }
    });

    socket.on(ClientEvents.CANVAS_OP, (op: CanvasOp, ack?: (value: unknown) => void) => {
      if (!data.roomId || !data.user) {
        ack?.({ ok: false, error: 'Not in a room' });
        return;
      }
      const applied = roomStore.applyCanvasOp(data.roomId, data.user.id, op);
      if (!applied) {
        ack?.({ ok: false, error: 'Operation rejected' });
        const snapshot = roomStore.snapshot(data.roomId);
        socket.emit(ServerEvents.SNAPSHOT, snapshot);
        return;
      }
      io.to(data.roomId).emit(ServerEvents.CANVAS_OP, { op: applied, actorId: data.user.id });
      ack?.({ ok: true, op: applied });
    });

    socket.on(ClientEvents.TEXT_OP, (op: TextOp, ack?: (value: unknown) => void) => {
      if (!data.roomId || !data.user) {
        ack?.({ ok: false, error: 'Not in a room' });
        return;
      }
      const result = roomStore.applyDocumentOp(data.roomId, data.user.id, {
        ...op,
        clientId: data.user.id,
      });
      if ('error' in result) {
        ack?.({
          ok: false,
          error: result.error,
          snapshot: { content: result.snapshot.content, version: result.snapshot.version },
        });
        socket.emit(ServerEvents.TEXT_REJECT, {
          error: result.error,
          snapshot: result.snapshot,
        });
        return;
      }
      socket.to(data.roomId).emit(ServerEvents.TEXT_OP, result.applied);
      ack?.({ ok: true, applied: result.applied });
    });

    socket.on(ClientEvents.CHAT_SEND, (payload: ChatSendPayload, ack?: (value: unknown) => void) => {
      if (!data.roomId || !data.user) {
        ack?.({ ok: false, error: 'Not in a room' });
        return;
      }
      const message = roomStore.addChat(data.roomId, data.user, payload?.body ?? '');
      if (!message) {
        ack?.({ ok: false, error: 'Empty message' });
        return;
      }
      io.to(data.roomId).emit(ServerEvents.CHAT_MESSAGE, message);
      ack?.({ ok: true, message });
    });

    socket.on(ClientEvents.LEAVE_ROOM, () => {
      leaveCurrentRoom(io, socket, data);
    });

    socket.on('disconnect', () => {
      leaveCurrentRoom(io, socket, data);
    });
  });

  setInterval(() => {
    const expired = roomStore.expirePresence();
    for (const item of expired) {
      io.to(item.roomId).emit(ServerEvents.PRESENCE_LEAVE, { userId: item.userId });
      const snapshot = roomStore.snapshot(item.roomId);
      if (snapshot) {
        io.to(item.roomId).emit(ServerEvents.PRESENCE_SYNC, snapshot.presence);
      }
    }
    roomStore.pruneIdleRooms();
  }, 5000);

  return io;
}

function leaveCurrentRoom(io: Server, socket: Socket, data: SocketData): void {
  if (!data.roomId || !data.user) return;
  const roomId = data.roomId;
  const userId = data.user.id;
  socket.leave(roomId);
  roomStore.detachSocket(roomId, userId);
  io.to(roomId).emit(ServerEvents.PRESENCE_LEAVE, { userId });
  const snapshot = roomStore.snapshot(roomId);
  if (snapshot) {
    io.to(roomId).emit(ServerEvents.PRESENCE_SYNC, snapshot.presence);
  }
  data.roomId = undefined;
  data.user = undefined;
}
