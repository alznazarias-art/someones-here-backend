# someone's here — backend

This is the real backend: it gives you an actual server, database, and live
two-way chat, so messages sent on the site really reach you and your replies
really reach them — instead of the demo version, which only fakes replies
inside each visitor's own browser.

## What's in here

- `server.js` — Express + Socket.io server. Handles visitor sessions, chat
  messages (saved + broadcast live), and customer care tickets.
- `package.json` — dependencies.
- Uses SQLite (`better-sqlite3`) as the database — a single file, zero setup,
  good enough until you have real scale. Can be swapped for Postgres later
  with minimal changes.

## Running it locally (to test before deploying)

```bash
npm install
npm start
```

This starts the server on `http://localhost:3001`. You can test the REST
endpoints with curl or Postman, e.g.:

```bash
curl -X POST http://localhost:3001/api/support \
  -H "Content-Type: application/json" \
  -d '{"name":"test","email":"a@b.com","message":"hello"}'
```

## Deploying it for real (so it has a live URL)

The easiest free/cheap options that support both a running Node server and
WebSockets (needed for real-time chat):

### Option A — Render.com
1. Push this `backend/` folder to a GitHub repo.
2. On render.com, click "New Web Service", connect the repo.
3. Build command: `npm install`
4. Start command: `npm start`
5. Render gives you a URL like `https://someones-here.onrender.com`.

### Option B — Railway.app
1. Same idea — push to GitHub, "New Project" → "Deploy from GitHub repo".
2. Railway auto-detects Node and runs `npm start`.
3. You get a URL like `https://someones-here.up.railway.app`.

Both have free tiers that are fine to start with.

## Connecting the frontend to this backend

Once deployed, in `index.html` and `dashboard.html`, the chat/support code
currently uses `window.storage` (a Claude-artifact-only demo feature) — that
needs to be swapped for real calls to this server:

- Replace `window.storage.set('support_messages', ...)` with a `fetch()`
  POST to `https://your-backend-url/api/support`
- Replace the fake canned-reply chat logic with a Socket.io client
  (`<script src="https://cdn.socket.io/4.7.5/socket.io.min.js"></script>`)
  connecting to `https://your-backend-url`, joining a room per visitor, and
  listening for `new_message` events.
- The dashboard connects the same way, joining every active room (or just
  listening to the global `dashboard_update` event) so you see messages the
  moment they arrive.

I can wire this connection up for you once the backend is deployed and you
have a live URL — just paste it back to me.

## Not included yet (next steps)

- Real Google OAuth (currently the frontend fakes this)
- Payment gateway integration (Razorpay recommended for India)
- Production-grade hosting for the SQLite file (works fine at small scale;
  worth moving to Postgres if this grows)
