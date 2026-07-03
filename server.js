// server.js
// Real-time chat backend for "someone's here"
// Handles: visitor <-> listener (Wren) messaging, customer care tickets, basic session tracking
//
// Run locally:   npm install && npm start
// Deploy:        push this folder to Railway / Render / Fly.io as a Node service
//                (see README.md for step-by-step deploy instructions)

const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
const Database = require('better-sqlite3');
const { nanoid } = require('nanoid');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// ---------- Database ----------
const db = new Database('someones_here.db');
db.exec(`
  CREATE TABLE IF NOT EXISTS visitors (
    id TEXT PRIMARY KEY,
    name TEXT,
    age INTEGER,
    gender TEXT,
    language TEXT,
    created_at INTEGER
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    visitor_id TEXT,
    sender TEXT,        -- 'visitor' or 'wren'
    body TEXT,
    is_crisis INTEGER DEFAULT 0,
    created_at INTEGER
  );

  CREATE TABLE IF NOT EXISTS support_tickets (
    id TEXT PRIMARY KEY,
    name TEXT,
    email TEXT,
    message TEXT,
    reply TEXT,
    created_at INTEGER
  );
`);

// ---------- Crisis keyword check (mirrors the frontend's safety net) ----------
const CRISIS_WORDS = ['suicide','kill myself','end my life','want to die','hurt myself','self harm','self-harm','no reason to live'];
function isCrisisMessage(text){
  const lower = text.toLowerCase();
  return CRISIS_WORDS.some(w => lower.includes(w));
}

// ---------- REST endpoints ----------

// Visitor starts a session (called right after they finish the mood/login step)
app.post('/api/session', (req, res) => {
  const { name, age, gender, language } = req.body;
  const id = nanoid(10);
  db.prepare(`INSERT INTO visitors (id, name, age, gender, language, created_at) VALUES (?,?,?,?,?,?)`)
    .run(id, name || 'anonymous', age || null, gender || null, language || 'English', Date.now());
  res.json({ visitorId: id });
});

// Visitor's chat history (for the "your earlier conversation" reload)
app.get('/api/messages/:visitorId', (req, res) => {
  const rows = db.prepare(`SELECT * FROM messages WHERE visitor_id = ? ORDER BY created_at ASC`)
    .all(req.params.visitorId);
  res.json(rows);
});

// Dashboard: list all visitors with their latest message (this is what powers "live chats" for real)
app.get('/api/dashboard/chats', (req, res) => {
  const rows = db.prepare(`
    SELECT v.id, v.name, v.age, v.gender, v.language,
           (SELECT body FROM messages m WHERE m.visitor_id = v.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
           (SELECT created_at FROM messages m WHERE m.visitor_id = v.id ORDER BY m.created_at DESC LIMIT 1) AS last_time
    FROM visitors v
    ORDER BY last_time DESC
  `).all();
  res.json(rows);
});

// Support tickets (customer care — same shape as the current window.storage version, now server-side)
app.post('/api/support', (req, res) => {
  const { name, email, message } = req.body;
  const id = 'T' + nanoid(6).toUpperCase();
  db.prepare(`INSERT INTO support_tickets (id, name, email, message, reply, created_at) VALUES (?,?,?,?,?,?)`)
    .run(id, name || 'anonymous', email || '', message, '', Date.now());
  res.json({ ticketId: id });
});

app.get('/api/support', (req, res) => {
  const rows = db.prepare(`SELECT * FROM support_tickets ORDER BY created_at DESC`).all();
  res.json(rows);
});

app.post('/api/support/:id/reply', (req, res) => {
  const { reply } = req.body;
  db.prepare(`UPDATE support_tickets SET reply = ? WHERE id = ?`).run(reply, req.params.id);
  res.json({ ok: true });
});

// ---------- Real-time chat via Socket.io ----------
// Rooms are keyed by visitorId, so a visitor and Wren (dashboard) both join the same room.

io.on('connection', (socket) => {

  socket.on('join_room', ({ visitorId, role }) => {
    socket.join(visitorId);
    socket.data.visitorId = visitorId;
    socket.data.role = role; // 'visitor' or 'wren'
  });

  socket.on('send_message', ({ visitorId, sender, body }) => {
    const id = nanoid(12);
    const crisis = isCrisisMessage(body) ? 1 : 0;
    const created_at = Date.now();

    db.prepare(`INSERT INTO messages (id, visitor_id, sender, body, is_crisis, created_at) VALUES (?,?,?,?,?,?)`)
      .run(id, visitorId, sender, body, crisis, created_at);

    // Broadcast to everyone in this visitor's room (the visitor's browser + Wren's dashboard)
    io.to(visitorId).emit('new_message', { id, visitorId, sender, body, isCrisis: !!crisis, created_at });

    // Also notify the dashboard's global feed so new/unseen conversations show up without opening the room
    io.emit('dashboard_update', { visitorId, last_message: body, last_time: created_at });
  });

});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`someone's here backend running on port ${PORT}`));
