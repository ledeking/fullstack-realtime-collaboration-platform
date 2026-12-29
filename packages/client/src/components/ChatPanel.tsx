import { FormEvent, useEffect, useRef, useState } from 'react';
import type { ChatMessage, PresenceState } from '@demo/shared';

interface Props {
  messages: ChatMessage[];
  people: PresenceState[];
  onSend: (body: string) => void;
}

export function ChatPanel({ messages, people, onSend }: Props) {
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const typing = people.filter((person) => person.typing);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    onSend(body);
    setDraft('');
  };

  return (
    <aside className="chat-panel">
      <header>
        <h2>Room chat</h2>
        <p>{people.length + 1} collaborators</p>
      </header>
      <div className="chat-log">
        {messages.length === 0 ? <p className="empty">No messages yet. Say hello.</p> : null}
        {messages.map((message) => (
          <article key={message.id} className="chat-message">
            <div className="chat-meta">
              <span className="dot" style={{ background: message.authorColor }} />
              <strong>{message.authorName}</strong>
              <time>{formatTime(message.createdAt)}</time>
            </div>
            <p>{message.body}</p>
          </article>
        ))}
        <div ref={endRef} />
      </div>
      {typing.length > 0 ? (
        <p className="typing-hint">{typing.map((person) => person.displayName).join(', ')} typing…</p>
      ) : null}
      <form onSubmit={submit} className="chat-form">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Message the room"
          maxLength={2000}
        />
        <button type="submit">Send</button>
      </form>
    </aside>
  );
}

function formatTime(value: number): string {
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
