import type {
  AppliedTextOp,
  CanvasOp,
  CanvasTool,
  ChatMessage,
  Point,
  PresenceState,
  RoomSnapshot,
  TextOp,
  UserIdentity,
} from './types.js';

export const ClientEvents = {
  JOIN_ROOM: 'room:join',
  LEAVE_ROOM: 'room:leave',
  HEARTBEAT: 'presence:heartbeat',
  CURSOR: 'presence:cursor',
  TOOL: 'presence:tool',
  VIEW: 'presence:view',
  TYPING: 'presence:typing',
  SELECTION: 'presence:selection',
  CANVAS_OP: 'canvas:op',
  TEXT_OP: 'document:op',
  CHAT_SEND: 'chat:send',
  REQUEST_SNAPSHOT: 'room:snapshot',
} as const;

export const ServerEvents = {
  SNAPSHOT: 'room:snapshot',
  PRESENCE_SYNC: 'presence:sync',
  PRESENCE_JOIN: 'presence:join',
  PRESENCE_LEAVE: 'presence:leave',
  PRESENCE_UPDATE: 'presence:update',
  CANVAS_OP: 'canvas:op',
  TEXT_OP: 'document:op',
  TEXT_REJECT: 'document:reject',
  CHAT_MESSAGE: 'chat:message',
  ROOM_UPDATED: 'room:updated',
  ERROR: 'error',
} as const;

export interface JoinRoomPayload {
  roomId: string;
  user: UserIdentity;
  lastDocumentVersion?: number;
}

export interface CursorPayload {
  cursor: Point | null;
}

export interface ToolPayload {
  tool: CanvasTool;
}

export interface ViewPayload {
  view: 'board' | 'notes';
}

export interface TypingPayload {
  typing: boolean;
}

export interface SelectionPayload {
  objectId: string | null;
}

export interface ChatSendPayload {
  body: string;
}

export interface SnapshotAck {
  ok: boolean;
  snapshot?: RoomSnapshot;
  error?: string;
}

export interface TextOpAck {
  ok: boolean;
  applied?: AppliedTextOp;
  error?: string;
  snapshot?: { content: string; version: number };
}

export interface CanvasOpBroadcast {
  op: CanvasOp;
  actorId: string;
}

export interface PresenceLeavePayload {
  userId: string;
}

export interface RoomErrorPayload {
  message: string;
  code?: string;
}

export type { TextOp, ChatMessage, PresenceState };
