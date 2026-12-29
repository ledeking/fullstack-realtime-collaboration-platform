import {
  MAX_CANVAS_OBJECTS,
  MAX_CHAT_HISTORY,
  MAX_CHAT_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_OP_HISTORY,
  PRESENCE_COLORS,
  ROOM_CODE_LENGTH,
  applyTextOp,
  createId,
  createRoomCode,
  isNoop,
  normalizeRoomCode,
  pickColor,
  transformAgainstHistory,
  type AppliedTextOp,
  type CanvasObject,
  type CanvasOp,
  type ChatMessage,
  type DocumentState,
  type PresenceState,
  type RoomMeta,
  type RoomSnapshot,
  type RoomSummary,
  type TextOp,
  type UserIdentity,
} from '@demo/shared';
import { config } from '../config.js';
import { loadRooms, saveRooms, type PersistedRoom } from './persistence.js';

interface LiveRoom {
  room: RoomMeta;
  objects: Map<string, CanvasObject>;
  document: DocumentState;
  chat: ChatMessage[];
  presence: Map<string, PresenceState>;
  sockets: Map<string, string>;
  opHistory: AppliedTextOp[];
}

export class RoomStore {
  private rooms = new Map<string, LiveRoom>();
  private codes = new Map<string, string>();
  private persistTimer: NodeJS.Timeout | null = null;

  async hydrate(): Promise<void> {
    const persisted = await loadRooms();
    for (const item of persisted) {
      this.rooms.set(item.room.id, {
        room: item.room,
        objects: new Map(item.objects.map((object) => [object.id, object])),
        document: item.document,
        chat: item.chat.slice(-MAX_CHAT_HISTORY),
        presence: new Map(),
        sockets: new Map(),
        opHistory: [],
      });
      this.codes.set(item.room.code, item.room.id);
    }
  }

  listRooms(): RoomSummary[] {
    return [...this.rooms.values()]
      .map((live) => this.toSummary(live))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  getById(roomId: string): LiveRoom | undefined {
    return this.rooms.get(roomId);
  }

  getByCode(code: string): LiveRoom | undefined {
    const id = this.codes.get(normalizeRoomCode(code));
    return id ? this.rooms.get(id) : undefined;
  }

  createRoom(name: string): RoomMeta {
    const now = Date.now();
    const room: RoomMeta = {
      id: createId('room'),
      code: this.uniqueCode(),
      name: name.trim() || 'Untitled room',
      createdAt: now,
      updatedAt: now,
    };

    this.rooms.set(room.id, {
      room,
      objects: new Map(),
      document: {
        content: `# ${room.name}\n\nStart typing. Everyone in this room sees changes live.\n`,
        version: 0,
        updatedAt: now,
        updatedBy: null,
      },
      chat: [],
      presence: new Map(),
      sockets: new Map(),
      opHistory: [],
    });
    this.codes.set(room.code, room.id);
    this.schedulePersist();
    return room;
  }

  createUser(displayName: string): UserIdentity {
    const id = createId('user');
    return {
      id,
      displayName: displayName.trim() || 'Guest',
      color: pickColor(id, PRESENCE_COLORS),
    };
  }

  snapshot(roomId: string): RoomSnapshot | null {
    const live = this.rooms.get(roomId);
    if (!live) return null;
    return {
      room: live.room,
      objects: [...live.objects.values()],
      document: live.document,
      chat: live.chat,
      presence: [...live.presence.values()],
      serverTime: Date.now(),
    };
  }

  attachSocket(
    roomId: string,
    user: UserIdentity,
    socketId: string,
    view: PresenceState['view'] = 'board',
  ): PresenceState | null {
    const live = this.rooms.get(roomId);
    if (!live) return null;

    const presence: PresenceState = {
      userId: user.id,
      displayName: user.displayName,
      color: user.color,
      cursor: null,
      selection: null,
      tool: 'select',
      view,
      typing: false,
      lastSeen: Date.now(),
    };

    live.presence.set(user.id, presence);
    live.sockets.set(user.id, socketId);
    live.room.updatedAt = Date.now();
    return presence;
  }

  detachSocket(roomId: string, userId: string): void {
    const live = this.rooms.get(roomId);
    if (!live) return;
    live.presence.delete(userId);
    live.sockets.delete(userId);
    live.room.updatedAt = Date.now();
  }

  touchPresence(roomId: string, userId: string, patch: Partial<PresenceState>): PresenceState | null {
    const live = this.rooms.get(roomId);
    const current = live?.presence.get(userId);
    if (!live || !current) return null;
    const next = { ...current, ...patch, userId, lastSeen: Date.now() };
    live.presence.set(userId, next);
    return next;
  }

  expirePresence(now = Date.now()): Array<{ roomId: string; userId: string }> {
    const expired: Array<{ roomId: string; userId: string }> = [];
    for (const live of this.rooms.values()) {
      for (const presence of live.presence.values()) {
        if (now - presence.lastSeen > config.presenceTimeoutMs) {
          live.presence.delete(presence.userId);
          live.sockets.delete(presence.userId);
          expired.push({ roomId: live.room.id, userId: presence.userId });
        }
      }
    }
    return expired;
  }

  applyCanvasOp(roomId: string, actorId: string, op: CanvasOp): CanvasOp | null {
    const live = this.rooms.get(roomId);
    if (!live) return null;

    if (op.kind === 'clear') {
      live.objects.clear();
      this.bump(live);
      return op;
    }

    if (op.kind === 'delete') {
      const existing = live.objects.get(op.objectId);
      if (!existing) return null;
      if (op.version < existing.version) return null;
      live.objects.delete(op.objectId);
      this.bump(live);
      return op;
    }

    if (live.objects.size >= MAX_CANVAS_OBJECTS && !live.objects.has(op.object.id)) {
      return null;
    }

    const existing = live.objects.get(op.object.id);
    if (existing && op.object.version < existing.version) {
      return null;
    }

    const next: CanvasObject = {
      ...op.object,
      createdBy: existing?.createdBy ?? actorId,
      updatedAt: Date.now(),
      version: (existing?.version ?? 0) + 1,
    };
    live.objects.set(next.id, next);
    this.bump(live);
    return { kind: 'upsert', object: next };
  }

  applyDocumentOp(
    roomId: string,
    actorId: string,
    incoming: TextOp,
  ): { applied: AppliedTextOp; content: string } | { error: string; snapshot: DocumentState } {
    const live = this.rooms.get(roomId);
    if (!live) {
      return { error: 'Room not found', snapshot: emptyDocument() };
    }

    if (incoming.baseVersion > live.document.version) {
      return { error: 'Client is ahead of server', snapshot: live.document };
    }

    const history = live.opHistory
      .filter((op) => op.version > incoming.baseVersion)
      .map(stripApplied);

    let transformed = transformAgainstHistory(incoming, history);
    if (transformed.type === 'insert') {
      const text = (transformed.text ?? '').slice(0, MAX_NOTE_LENGTH);
      transformed = { ...transformed, text };
    }

    if (isNoop(transformed)) {
      const applied: AppliedTextOp = {
        ...transformed,
        version: live.document.version,
        appliedAt: Date.now(),
      };
      return { applied, content: live.document.content };
    }

    const content = applyTextOp(live.document.content, transformed);
    if (content.length > MAX_NOTE_LENGTH) {
      return { error: 'Document is too large', snapshot: live.document };
    }

    const applied: AppliedTextOp = {
      ...transformed,
      version: live.document.version + 1,
      appliedAt: Date.now(),
    };

    live.document = {
      content,
      version: applied.version,
      updatedAt: applied.appliedAt,
      updatedBy: actorId,
    };
    live.opHistory.push(applied);
    if (live.opHistory.length > MAX_OP_HISTORY) {
      live.opHistory.splice(0, live.opHistory.length - MAX_OP_HISTORY);
    }
    this.bump(live);
    return { applied, content };
  }

  addChat(roomId: string, user: UserIdentity, body: string): ChatMessage | null {
    const live = this.rooms.get(roomId);
    if (!live) return null;
    const text = body.trim().slice(0, MAX_CHAT_LENGTH);
    if (!text) return null;

    const message: ChatMessage = {
      id: createId('msg'),
      roomId,
      authorId: user.id,
      authorName: user.displayName,
      authorColor: user.color,
      body: text,
      createdAt: Date.now(),
    };
    live.chat.push(message);
    if (live.chat.length > MAX_CHAT_HISTORY) {
      live.chat.splice(0, live.chat.length - MAX_CHAT_HISTORY);
    }
    this.bump(live);
    return message;
  }

  pruneIdleRooms(now = Date.now()): string[] {
    const removed: string[] = [];
    for (const live of this.rooms.values()) {
      const idle = live.presence.size === 0 && now - live.room.updatedAt > config.roomIdleTtlMs;
      if (idle) {
        this.rooms.delete(live.room.id);
        this.codes.delete(live.room.code);
        removed.push(live.room.id);
      }
    }
    if (removed.length) this.schedulePersist();
    return removed;
  }

  async persistNow(): Promise<void> {
    const rooms: PersistedRoom[] = [...this.rooms.values()].map((live) => ({
      room: live.room,
      objects: [...live.objects.values()],
      document: live.document,
      chat: live.chat,
    }));
    await saveRooms(rooms);
  }

  private bump(live: LiveRoom): void {
    live.room.updatedAt = Date.now();
    this.schedulePersist();
  }

  private schedulePersist(): void {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      this.persistNow().catch((error) => console.error('Persist failed', error));
    }, config.persistDebounceMs);
  }

  private uniqueCode(): string {
    let code = createRoomCode(ROOM_CODE_LENGTH);
    while (this.codes.has(code)) {
      code = createRoomCode(ROOM_CODE_LENGTH);
    }
    return code;
  }

  private toSummary(live: LiveRoom): RoomSummary {
    return {
      id: live.room.id,
      code: live.room.code,
      name: live.room.name,
      createdAt: live.room.createdAt,
      updatedAt: live.room.updatedAt,
      participantCount: live.presence.size,
    };
  }
}

function stripApplied(op: AppliedTextOp): TextOp {
  return {
    opId: op.opId,
    clientId: op.clientId,
    type: op.type,
    index: op.index,
    text: op.text,
    length: op.length,
    baseVersion: op.baseVersion,
  };
}

function emptyDocument(): DocumentState {
  return { content: '', version: 0, updatedAt: 0, updatedBy: null };
}

export const roomStore = new RoomStore();
