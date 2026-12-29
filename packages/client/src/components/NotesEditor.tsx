import { useEffect, useRef } from 'react';
import type { DocumentState, PresenceState } from '@demo/shared';

interface Props {
  document: DocumentState;
  people: PresenceState[];
  onChange: (content: string) => void;
  onTyping: (typing: boolean) => void;
}

export function NotesEditor({ document, people, onChange, onTyping }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const typingTimer = useRef<number | null>(null);
  const remoteWriters = people.filter((person) => person.view === 'notes' && person.typing);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (node.value !== document.content) {
      const start = node.selectionStart;
      const end = node.selectionEnd;
      node.value = document.content;
      const max = document.content.length;
      node.setSelectionRange(Math.min(start, max), Math.min(end, max));
    }
  }, [document.content]);

  return (
    <section className="notes-editor">
      <div className="notes-toolbar">
        <div>
          <h2>Shared notes</h2>
          <p>Edits sync instantly with operational transforms.</p>
        </div>
        <div className="notes-meta">
          <span>v{document.version}</span>
          {remoteWriters.length > 0 ? (
            <span>{remoteWriters.map((person) => person.displayName).join(', ')} editing</span>
          ) : (
            <span>Up to date</span>
          )}
        </div>
      </div>
      <textarea
        ref={ref}
        defaultValue={document.content}
        spellCheck
        onChange={(event) => {
          onChange(event.target.value);
          onTyping(true);
          if (typingTimer.current) window.clearTimeout(typingTimer.current);
          typingTimer.current = window.setTimeout(() => onTyping(false), 900);
        }}
        onBlur={() => onTyping(false)}
      />
    </section>
  );
}
