import { useState } from 'react';
import { LobbyPage } from './pages/LobbyPage';
import { RoomPage } from './pages/RoomPage';
import { loadSession, type Session } from './lib/session';

export default function App() {
  const [session, setSession] = useState<Session | null>(() => loadSession());

  if (!session) {
    return <LobbyPage onEnter={setSession} />;
  }

  return <RoomPage session={session} onLeave={() => setSession(null)} />;
}
