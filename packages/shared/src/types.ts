import type { CANVAS_TOOLS } from './constants.js';

export type CanvasTool = (typeof CANVAS_TOOLS)[number];

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface UserIdentity {
  id: string;
  displayName: string;
  color: string;
}

export interface RoomSummary {
  id: string;
  code: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  participantCount: number;
}

export interface RoomMeta {
  id: string;
  code: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface Point {
  x: number;
  y: number;
}

export type CanvasObjectType = 'pen' | 'rectangle' | 'ellipse' | 'line' | 'arrow' | 'sticky';

export interface CanvasObject {
  id: string;
  type: CanvasObjectType;
  x: number;
  y: number;
  width: number;
  height: number;
  points?: Point[];
  text?: string;
  stroke: string;
  fill: string;
  strokeWidth: number;
  rotation: number;
  createdBy: string;
  updatedAt: number;
  version: number;
}

export interface DocumentState {
  content: string;
  version: number;
  updatedAt: number;
  updatedBy: string | null;
}

export type TextOpType = 'insert' | 'delete';

export interface TextOp {
  opId: string;
  clientId: string;
  type: TextOpType;
  index: number;
  text?: string;
  length?: number;
  baseVersion: number;
}

export interface AppliedTextOp extends TextOp {
  version: number;
  appliedAt: number;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  body: string;
  createdAt: number;
}

export interface PresenceState {
  userId: string;
  displayName: string;
  color: string;
  cursor: Point | null;
  selection: { objectId: string } | null;
  tool: CanvasTool;
  view: 'board' | 'notes';
  typing: boolean;
  lastSeen: number;
}

export interface RoomSnapshot {
  room: RoomMeta;
  objects: CanvasObject[];
  document: DocumentState;
  chat: ChatMessage[];
  presence: PresenceState[];
  serverTime: number;
}

export type CanvasOp =
  | { kind: 'upsert'; object: CanvasObject }
  | { kind: 'delete'; objectId: string; version: number }
  | { kind: 'clear' };

export interface ApiError {
  error: string;
  code?: string;
}

export interface CreateRoomRequest {
  name: string;
  displayName: string;
}

export interface JoinRoomRequest {
  code: string;
  displayName: string;
}

export interface SessionResponse {
  user: UserIdentity;
  room: RoomMeta;
}
