import { useEffect, useState } from 'react';
import type { CanvasTool } from '@demo/shared';
import { ChatPanel } from '../components/ChatPanel';
import { NotesEditor } from '../components/NotesEditor';
import { PresenceBar } from '../components/PresenceBar';
import { Toolbar } from '../components/Toolbar';
import { Whiteboard } from '../components/Whiteboard';
import { useRoomSession } from '../hooks/useRoomSession';
import { clearSession, type Session } from '../lib/session';

interface Props {
  session: Session;
  onLeave: () => void;
}

export function RoomPage({ session, onLeave }: Props) {
  const room = useRoomSession(session);
  const [view, setView] = useState<'board' | 'notes'>('board');
  const [tool, setTool] = useState<CanvasTool>('pen');
  const [color, setColor] = useState(session.user.color);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    room.sendView(view);
  }, [room.sendView, view]);

  useEffect(() => {
    room.sendTool(tool);
  }, [room.sendTool, tool]);

  const leave = () => {
    clearSession();
    onLeave();
  };

  const copyCode = async () => {
    await navigator.clipboard.writeText(session.room.code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <div className="room-shell">
      <header className="room-top">
        <div>
          <p className="eyebrow">Room</p>
          <h1>{session.room.name}</h1>
        </div>
        <button type="button" className="code-chip" onClick={() => void copyCode()}>
          {copied ? 'Copied' : session.room.code}
        </button>
        <div className="view-toggle">
          <button type="button" className={view === 'board' ? 'active' : ''} onClick={() => setView('board')}>
            Board
          </button>
          <button type="button" className={view === 'notes' ? 'active' : ''} onClick={() => setView('notes')}>
            Notes
          </button>
        </div>
        <PresenceBar self={session.user} people={room.presence} status={room.status} />
        <button type="button" className="ghost" onClick={leave}>
          Leave
        </button>
      </header>

      {room.error ? <p className="error-banner">{room.error}</p> : null}

      <div className="room-body">
        <div className="stage">
          {view === 'board' ? (
            <>
              <Toolbar
                tool={tool}
                color={color}
                onTool={setTool}
                onColor={setColor}
                onClear={() => room.sendCanvasOp({ kind: 'clear' })}
              />
              <Whiteboard
                objects={room.objects}
                tool={tool}
                color={color}
                userId={session.user.id}
                others={room.others}
                onOp={room.sendCanvasOp}
                onCursor={room.sendCursor}
                onSelect={room.sendSelection}
              />
            </>
          ) : room.document ? (
            <NotesEditor
              document={room.document}
              people={room.others}
              onChange={room.updateDocument}
              onTyping={room.sendTyping}
            />
          ) : (
            <p className="empty">Loading notes…</p>
          )}
        </div>
        <ChatPanel messages={room.chat} people={room.others} onSend={room.sendChat} />
      </div>
    </div>
  );
}
