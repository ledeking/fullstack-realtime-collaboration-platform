import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ClientEvents,
  ServerEvents,
  applyTextOp,
  createId,
  diffToOps,
  transformOp,
  type AppliedTextOp,
  type CanvasObject,
  type CanvasOp,
  type CanvasTool,
  type ChatMessage,
  type ConnectionStatus,
  type DocumentState,
  type Point,
  type PresenceState,
  type RoomSnapshot,
  type TextOp,
} from '@demo/shared';
import { getSocket } from '../lib/socket';
import type { Session } from '../lib/session';

interface PendingOp {
  op: TextOp;
}

export function useRoomSession(session: Session | null) {
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [objects, setObjects] = useState<CanvasObject[]>([]);
  const [document, setDocument] = useState<DocumentState | null>(null);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [presence, setPresence] = useState<PresenceState[]>([]);
  const [error, setError] = useState<string | null>(null);

  const documentRef = useRef<DocumentState | null>(null);
  const versionRef = useRef(0);
  const pendingRef = useRef<PendingOp[]>([]);
  const sendingRef = useRef(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  documentRef.current = document;
  if (document) versionRef.current = Math.max(versionRef.current, document.version);

  const applySnapshot = useCallback((next: RoomSnapshot) => {
    setSnapshot(next);
    setObjects(next.objects);
    setDocument(next.document);
    setChat(next.chat);
    setPresence(next.presence);
    pendingRef.current = [];
    sendingRef.current = false;
    versionRef.current = next.document.version;
  }, []);

  const flushQueue = useCallback(() => {
    const current = sessionRef.current;
    if (!current || sendingRef.current) return;
    const next = pendingRef.current[0];
    if (!next) return;

    sendingRef.current = true;
    const socket = getSocket();
    socket.emit(
      ClientEvents.TEXT_OP,
      { ...next.op, baseVersion: versionRef.current, clientId: current.user.id },
      (ack: { ok: boolean; applied?: AppliedTextOp; snapshot?: { content: string; version: number } }) => {
        sendingRef.current = false;
        if (!ack?.ok || !ack.applied) {
          if (ack?.snapshot) {
            versionRef.current = ack.snapshot.version;
            setDocument((prev) =>
              prev
                ? { ...prev, content: ack.snapshot!.content, version: ack.snapshot!.version }
                : prev,
            );
          }
          pendingRef.current = [];
          return;
        }
        pendingRef.current.shift();
        versionRef.current = ack.applied.version;
        setDocument((prev) => (prev ? { ...prev, version: ack.applied!.version } : prev));
        flushQueue();
      },
    );
  }, []);

  useEffect(() => {
    if (!session) return;

    const socket = getSocket();
    setStatus('connecting');
    setError(null);

    const join = () => {
      socket.emit(
        ClientEvents.JOIN_ROOM,
        { roomId: session.room.id, user: session.user },
        (ack: { ok: boolean; snapshot?: RoomSnapshot; error?: string }) => {
          if (!ack?.ok || !ack.snapshot) {
            setError(ack?.error || 'Unable to join room');
            setStatus('disconnected');
            return;
          }
          applySnapshot(ack.snapshot);
          setStatus('connected');
        },
      );
    };

    const onConnect = () => {
      setStatus('connecting');
      join();
    };
    const onDisconnect = () => setStatus('reconnecting');
    const onSnapshot = (next: RoomSnapshot) => applySnapshot(next);
    const onPresenceSync = (list: PresenceState[]) => setPresence(list);
    const onPresenceJoin = (person: PresenceState) => {
      setPresence((prev) => [...prev.filter((item) => item.userId !== person.userId), person]);
    };
    const onPresenceLeave = ({ userId }: { userId: string }) => {
      setPresence((prev) => prev.filter((item) => item.userId !== userId));
    };
    const onPresenceUpdate = (person: PresenceState) => {
      setPresence((prev) => [...prev.filter((item) => item.userId !== person.userId), person]);
    };
    const onCanvas = ({ op }: { op: CanvasOp }) => {
      setObjects((prev) => applyCanvasLocal(prev, op));
    };
    const onChat = (message: ChatMessage) => {
      setChat((prev) => (prev.some((item) => item.id === message.id) ? prev : [...prev, message]));
    };
    const onText = (applied: AppliedTextOp) => {
      if (applied.clientId === session.user.id) return;
      setDocument((prev) => {
        if (!prev) return prev;
        let op: TextOp = applied;
        for (const pending of pendingRef.current) {
          op = transformOp(op, pending.op);
        }
        versionRef.current = Math.max(versionRef.current, applied.version);
        return {
          ...prev,
          content: applyTextOp(prev.content, op),
          version: Math.max(prev.version, applied.version),
          updatedAt: applied.appliedAt,
          updatedBy: applied.clientId,
        };
      });
    };
    const onReject = (payload: { snapshot: DocumentState }) => {
      versionRef.current = payload.snapshot.version;
      setDocument(payload.snapshot);
      pendingRef.current = [];
    };
    const onError = (payload: { message: string }) => setError(payload.message);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on(ServerEvents.SNAPSHOT, onSnapshot);
    socket.on(ServerEvents.PRESENCE_SYNC, onPresenceSync);
    socket.on(ServerEvents.PRESENCE_JOIN, onPresenceJoin);
    socket.on(ServerEvents.PRESENCE_LEAVE, onPresenceLeave);
    socket.on(ServerEvents.PRESENCE_UPDATE, onPresenceUpdate);
    socket.on(ServerEvents.CANVAS_OP, onCanvas);
    socket.on(ServerEvents.CHAT_MESSAGE, onChat);
    socket.on(ServerEvents.TEXT_OP, onText);
    socket.on(ServerEvents.TEXT_REJECT, onReject);
    socket.on(ServerEvents.ERROR, onError);

    socket.connect();
    if (socket.connected) join();

    const heartbeat = window.setInterval(() => {
      socket.emit(ClientEvents.HEARTBEAT);
    }, 4000);

    return () => {
      window.clearInterval(heartbeat);
      socket.emit(ClientEvents.LEAVE_ROOM);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off(ServerEvents.SNAPSHOT, onSnapshot);
      socket.off(ServerEvents.PRESENCE_SYNC, onPresenceSync);
      socket.off(ServerEvents.PRESENCE_JOIN, onPresenceJoin);
      socket.off(ServerEvents.PRESENCE_LEAVE, onPresenceLeave);
      socket.off(ServerEvents.PRESENCE_UPDATE, onPresenceUpdate);
      socket.off(ServerEvents.CANVAS_OP, onCanvas);
      socket.off(ServerEvents.CHAT_MESSAGE, onChat);
      socket.off(ServerEvents.TEXT_OP, onText);
      socket.off(ServerEvents.TEXT_REJECT, onReject);
      socket.off(ServerEvents.ERROR, onError);
      socket.disconnect();
    };
  }, [applySnapshot, session]);

  const others = useMemo(
    () => presence.filter((person) => person.userId !== session?.user.id),
    [presence, session?.user.id],
  );

  const sendCursor = useCallback((cursor: Point | null) => {
    getSocket().emit(ClientEvents.CURSOR, { cursor });
  }, []);

  const sendTool = useCallback((tool: CanvasTool) => {
    getSocket().emit(ClientEvents.TOOL, { tool });
  }, []);

  const sendView = useCallback((view: 'board' | 'notes') => {
    getSocket().emit(ClientEvents.VIEW, { view });
  }, []);

  const sendTyping = useCallback((typing: boolean) => {
    getSocket().emit(ClientEvents.TYPING, { typing });
  }, []);

  const sendSelection = useCallback((objectId: string | null) => {
    getSocket().emit(ClientEvents.SELECTION, { objectId });
  }, []);

  const sendCanvasOp = useCallback((op: CanvasOp) => {
    setObjects((prev) => applyCanvasLocal(prev, op));
    getSocket().emit(ClientEvents.CANVAS_OP, op);
  }, []);

  const sendChat = useCallback((body: string) => {
    getSocket().emit(ClientEvents.CHAT_SEND, { body });
  }, []);

  const updateDocument = useCallback(
    (nextContent: string) => {
      const current = sessionRef.current;
      const doc = documentRef.current;
      if (!current || !doc) return;
      const ops = diffToOps(doc.content, nextContent);
      const nextDoc = { ...doc, content: nextContent, updatedBy: current.user.id, updatedAt: Date.now() };
      documentRef.current = nextDoc;
      setDocument(nextDoc);
      for (const partial of ops) {
        pendingRef.current.push({
          op: {
            opId: createId('op'),
            clientId: current.user.id,
            type: partial.type,
            index: partial.index,
            text: partial.text,
            length: partial.length,
            baseVersion: versionRef.current,
          },
        });
      }
      flushQueue();
    },
    [flushQueue],
  );

  return {
    status,
    error,
    snapshot,
    objects,
    document,
    chat,
    presence,
    others,
    sendCursor,
    sendTool,
    sendView,
    sendTyping,
    sendSelection,
    sendCanvasOp,
    sendChat,
    updateDocument,
  };
}

function applyCanvasLocal(objects: CanvasObject[], op: CanvasOp): CanvasObject[] {
  if (op.kind === 'clear') return [];
  if (op.kind === 'delete') return objects.filter((item) => item.id !== op.objectId);
  const index = objects.findIndex((item) => item.id === op.object.id);
  if (index === -1) return [...objects, op.object];
  const next = objects.slice();
  next[index] = op.object;
  return next;
}
