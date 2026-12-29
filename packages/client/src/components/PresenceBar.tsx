import type { ConnectionStatus, PresenceState, UserIdentity } from '@demo/shared';

interface Props {
  self: UserIdentity;
  people: PresenceState[];
  status: ConnectionStatus;
}

export function PresenceBar({ self, people, status }: Props) {
  const everyone = [
    {
      userId: self.id,
      displayName: `${self.displayName} (you)`,
      color: self.color,
    },
    ...people.filter((person) => person.userId !== self.id),
  ];

  return (
    <div className="presence-bar">
      <div className={`status-pill status-${status}`}>{labelFor(status)}</div>
      <div className="avatar-stack">
        {everyone.slice(0, 8).map((person) => (
          <div
            key={person.userId}
            className="avatar"
            title={person.displayName}
            style={{ background: person.color }}
          >
            {initials(person.displayName)}
          </div>
        ))}
        {everyone.length > 8 ? <div className="avatar more">+{everyone.length - 8}</div> : null}
      </div>
      <span className="presence-count">{everyone.length} online</span>
    </div>
  );
}

function initials(name: string): string {
  return name
    .replace(' (you)', '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function labelFor(status: ConnectionStatus): string {
  if (status === 'connected') return 'Live';
  if (status === 'connecting') return 'Connecting';
  if (status === 'reconnecting') return 'Reconnecting';
  return 'Offline';
}
