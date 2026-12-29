# Fullstack realtime collaboration platform

Real-time collaboration platform with WebSocket communication, presence, and synchronised state.

Fullstack realtime collaboration platform is a TypeScript monorepo. People create or join a room, then work together on a shared whiteboard and a shared notes document. The server keeps authoritative room state, broadcasts operations over Socket.IO, and tracks who is online, where their cursor is, and what they are editing.

For technical support, questions, or collaboration opportunities, feel free to contact me at [gmail: rainydaylover1222@gmail.com, telegram: https://t.me/ledeking].

## Features

- **Rooms** — create a named room or join with a short code
- **WebSocket transport** — Socket.IO rooms, acknowledgements, reconnect, and heartbeats
- **Presence** — live participant list, colors, cursors, current tool/view, and typing indicators
- **Synchronised whiteboard** — pen, shapes, arrows, sticky notes, select/move, erase, and clear
- **Synchronised notes** — concurrent text editing with operational transformation (OT)
- **Room chat** — persisted message history for the room
- **Disk persistence** — rooms, canvas objects, notes, and chat survive a server restart

## Architecture

```
packages/
  shared/   Protocol types, event names, OT helpers
  server/   Express HTTP API + Socket.IO realtime server
  client/   React + Vite collaboration UI
```

```
 Browser (React)
    |  REST: create / join / list rooms
    |  WS:   presence, canvas ops, text ops, chat
    v
 Express + Socket.IO
    |
    +--> in-memory RoomStore (authoritative state)
    +--> data/rooms.json (debounced persistence)
```

The server is the source of truth:

1. A client applies a local edit immediately for responsiveness.
2. The client sends the operation to the server.
3. The server validates, transforms, or versions the operation.
4. The server broadcasts the accepted result to everyone in the room.

Canvas objects use last-write-wins with per-object versions. Notes use OT so concurrent inserts and deletes converge. Presence is ephemeral and expires if heartbeats stop.

## Requirements

- Node.js 18 or newer
- npm 9 or newer

## Setup

Dependencies are declared but not installed by this scaffold. From the repository root:

```bash
# macOS / Linux
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env

npm install
npm run dev
```

Then open [http://localhost:5173](http://localhost:5173).

| Service | URL |
| --- | --- |
| Client | http://localhost:5173 |
| API / WebSocket | http://localhost:4000 |
| Health check | http://localhost:4000/api/health |

`npm run dev` builds the shared package, then starts the shared compiler, API server, and Vite client together.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start shared watch, server, and client |
| `npm run build` | Typecheck/build shared, server, and client |
| `npm start` | Run the compiled server |
| `npm run typecheck` | Typecheck all packages |

## How to collaborate

1. Enter a display name and create a room.
2. Copy the room code from the header.
3. Open a second browser window, join with the same code, and use a different name.
4. Draw on the board, edit notes, move the cursor, and send chat messages. The other window updates live.

## HTTP API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness |
| `GET` | `/api/rooms` | List rooms and online counts |
| `GET` | `/api/rooms/:code` | Look up a room by code |
| `POST` | `/api/rooms` | Create a room and identity |
| `POST` | `/api/rooms/join` | Join a room and receive an identity |

Create / join body:

```json
{ "name": "Design critique", "displayName": "Ada" }
```

```json
{ "code": "AB12CD", "displayName": "Lin" }
```

## Realtime events

Client → server:

- `room:join`, `room:leave`, `room:snapshot`
- `presence:heartbeat`, `presence:cursor`, `presence:tool`, `presence:view`, `presence:typing`, `presence:selection`
- `canvas:op`
- `document:op`
- `chat:send`

Server → client:

- `room:snapshot`
- `presence:sync`, `presence:join`, `presence:leave`, `presence:update`
- `canvas:op`
- `document:op`, `document:reject`
- `chat:message`
- `error`

## Environment

See `.env.example`.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `4000` | Server port |
| `CLIENT_ORIGIN` | `http://localhost:5173` | CORS origin |
| `DATA_DIR` | `./data` | Persistence directory (relative to the server package when using workspaces) |
| `ROOM_IDLE_TTL_MS` | `86400000` | Drop empty rooms after this idle time |
| `PRESENCE_TIMEOUT_MS` | `15000` | Remove a participant after missed heartbeats |
| `VITE_API_URL` | empty | Optional absolute API origin; empty uses the Vite proxy |
| `VITE_SOCKET_URL` | page origin | Optional absolute Socket.IO origin |

## Project layout

```
.
├── packages/shared/src     Shared types, events, OT
├── packages/server/src     HTTP routes, room store, sockets
├── packages/client/src     Lobby, room UI, canvas, notes, chat
├── .env.example
├── .gitignore
└── README.md
```

## Notes

- Identity is session-based. There is no password login; each join creates a colored participant identity.
- Persistence is a JSON file, which is enough for local use and demos. Swap `RoomStore` persistence for Postgres or Redis if you deploy this for many concurrent rooms.
- Cursor traffic is throttled on the client. Document edits are queued and acknowledged one operation at a time.

## Contact Information

- Gmail: rainydaylover1222@gmail.com
- Telegram: https://t.me/ledeking
