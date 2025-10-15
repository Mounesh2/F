# Collaborative Whiteboard

## Getting Started

Requirements: Node 18+.

1. Install client deps
   - `npm install --prefix apps/client`
2. Install server deps
   - `npm install --prefix apps/server`
3. Run server
   - `npm run dev --prefix apps/server`
4. Run client (in another terminal)
   - `npm run dev --prefix apps/client`

Environment variables:
- `apps/client`: set `VITE_SERVER_URL` to your server URL (default `http://localhost:4000`).
- `apps/server`: optional `MONGODB_URI` for persistence; otherwise in-memory.

Endpoints:
- `GET /api/session`: returns `{ userId }` and sets cookie.
- `GET /api/boards/:id`: returns `{ boardId, strokes }`.
- `POST /api/boards/:id/save`: `{ ok: true }`.
