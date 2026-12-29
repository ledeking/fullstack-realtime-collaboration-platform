import { FormEvent, useEffect, useState } from 'react';
import { APP_NAME, type RoomSummary } from '@demo/shared';
import { createRoom, joinRoom, listRooms } from '../lib/api';
import { loadDisplayName, saveSession, type Session } from '../lib/session';

interface Props {
  onEnter: (session: Session) => void;
}

export function LobbyPage({ onEnter }: Props) {
  const [displayName, setDisplayName] = useState(loadDisplayName());
  const [roomName, setRoomName] = useState('Design critique');
  const [code, setCode] = useState('');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      const data = await listRooms();
      setRooms(data.rooms);
    } catch {
      setRooms([]);
    }
  };

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => window.clearInterval(timer);
  }, []);

  const enter = (session: Session) => {
    saveSession(session);
    onEnter(session);
  };

  const onCreate = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      enter(await createRoom(roomName, displayName));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create room');
    } finally {
      setBusy(false);
    }
  };

  const onJoin = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      enter(await joinRoom(code, displayName));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lobby">
      <div className="lobby-hero">
        <p className="eyebrow">Realtime collaboration platform</p>
        <h1>{APP_NAME}</h1>
        <p className="lede">
          Shared whiteboards, live notes, presence cursors, and room chat over WebSockets.
          Create a room, share the code, and work in the same state.
        </p>
      </div>

      <div className="lobby-grid">
        <form className="card" onSubmit={onCreate}>
          <h2>Create a room</h2>
          <label>
            Display name
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={32} required />
          </label>
          <label>
            Room name
            <input value={roomName} onChange={(e) => setRoomName(e.target.value)} maxLength={48} required />
          </label>
          <button disabled={busy} type="submit">
            Create and enter
          </button>
        </form>

        <form className="card" onSubmit={onJoin}>
          <h2>Join with a code</h2>
          <label>
            Display name
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={32} required />
          </label>
          <label>
            Room code
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={8}
              placeholder="AB12CD"
              required
            />
          </label>
          <button disabled={busy} type="submit">
            Join room
          </button>
        </form>
      </div>

      {error ? <p className="error-banner">{error}</p> : null}

      <section className="room-list card">
        <div className="room-list-head">
          <h2>Active rooms</h2>
          <button type="button" className="ghost" onClick={() => void refresh()}>
            Refresh
          </button>
        </div>
        {rooms.length === 0 ? <p className="empty">No rooms yet. Create the first one.</p> : null}
        <ul>
          {rooms.map((room) => (
            <li key={room.id}>
              <div>
                <strong>{room.name}</strong>
                <span>
                  {room.code} · {room.participantCount} online
                </span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!displayName.trim()) {
                    setError('Enter a display name first');
                    return;
                  }
                  setBusy(true);
                  try {
                    enter(await joinRoom(room.code, displayName));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Could not join room');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Join
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
