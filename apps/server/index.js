/* eslint-disable no-console */
const express = require('express');
const http = require('http');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { v4: uuidv4 } = require('uuid');
const mongoose = require('mongoose');
require('dotenv').config();

const PORT = process.env.PORT || 4000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const MONGODB_URI = process.env.MONGODB_URI || '';

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// In-memory fallback store for boards when MongoDB is not configured
class InMemoryBoardStore {
  constructor() {
    this.boardIdToStrokes = new Map();
  }
  async getBoard(boardId) {
    if (!this.boardIdToStrokes.has(boardId)) {
      this.boardIdToStrokes.set(boardId, []);
    }
    return { boardId, strokes: this.boardIdToStrokes.get(boardId) };
  }
  async saveBoard(boardId, strokes) {
    this.boardIdToStrokes.set(boardId, Array.isArray(strokes) ? strokes : []);
    return { ok: true };
  }
}

let BoardModel = null;
let boardStore = new InMemoryBoardStore();

(async () => {
  if (MONGODB_URI) {
    try {
      await mongoose.connect(MONGODB_URI, { dbName: process.env.MONGODB_DB || undefined });
      const pointSchema = new mongoose.Schema({ x: Number, y: Number }, { _id: false });
      const strokeSchema = new mongoose.Schema({
        id: String,
        userId: String,
        tool: { type: String, enum: ['pen', 'eraser'], default: 'pen' },
        color: String,
        size: Number,
        points: [pointSchema],
        createdAt: { type: Date, default: Date.now }
      }, { _id: false });
      const boardSchema = new mongoose.Schema({
        boardId: { type: String, index: true, unique: true },
        strokes: [strokeSchema]
      }, { timestamps: true });
      BoardModel = mongoose.model('Board', boardSchema);
      boardStore = {
        async getBoard(boardId) {
          let board = await BoardModel.findOne({ boardId }).lean();
          if (!board) {
            board = await BoardModel.create({ boardId, strokes: [] });
          }
          return { boardId: board.boardId, strokes: board.strokes || [] };
        },
        async saveBoard(boardId, strokes) {
          await BoardModel.updateOne({ boardId }, { $set: { strokes } }, { upsert: true });
          return { ok: true };
        }
      };
      console.log('[MongoDB] Connected and models initialized');
    } catch (err) {
      console.error('[MongoDB] Connection failed, falling back to in-memory store:', err.message);
      BoardModel = null;
      boardStore = new InMemoryBoardStore();
    }
  } else {
    console.log('[MongoDB] MONGODB_URI not set, using in-memory store');
  }
})();

// Ensure a userId cookie exists and return it in response
app.get('/api/session', (req, res) => {
  let userId = req.cookies.uid;
  if (!userId) {
    userId = uuidv4();
    res.cookie('uid', userId, {
      httpOnly: false, // client may read it if needed
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 365 // 1 year
    });
  }
  res.json({ userId });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Load board
app.get('/api/boards/:id', async (req, res) => {
  try {
    const boardId = req.params.id;
    const board = await boardStore.getBoard(boardId);
    res.json(board);
  } catch (err) {
    console.error('GET /api/boards/:id error', err);
    res.status(500).json({ error: 'Failed to load board' });
  }
});

// Save board
app.post('/api/boards/:id/save', async (req, res) => {
  try {
    const boardId = req.params.id;
    const { strokes } = req.body || {};
    await boardStore.saveBoard(boardId, Array.isArray(strokes) ? strokes : []);
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/boards/:id/save error', err);
    res.status(500).json({ error: 'Failed to save board' });
  }
});

const server = http.createServer(app);
const { Server } = require('socket.io');
const io = new Server(server, {
  cors: { origin: CLIENT_ORIGIN, methods: ['GET', 'POST'], credentials: true }
});

function parseCookieHeader(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  cookieHeader.split(';').forEach((c) => {
    const [k, v] = c.split('=');
    if (k && v) out[k.trim()] = decodeURIComponent(v.trim());
  });
  return out;
}

io.on('connection', (socket) => {
  const cookies = parseCookieHeader(socket.handshake.headers.cookie || '');
  let userId = cookies.uid;
  if (!userId) {
    userId = uuidv4();
  }
  socket.emit('session', { userId });

  socket.on('board:join', (payload) => {
    const boardId = typeof payload === 'string' ? payload : payload?.boardId;
    if (!boardId) return;
    socket.join(`board:${boardId}`);
    socket.data.boardId = boardId;
    socket.emit('board:joined', { boardId });
  });

  socket.on('drawing:begin', (evt) => {
    const { boardId } = evt || {};
    if (!boardId) return;
    const enriched = { ...evt, userId };
    socket.to(`board:${boardId}`).emit('drawing:begin', enriched);
  });

  socket.on('drawing:point', (evt) => {
    const { boardId } = evt || {};
    if (!boardId) return;
    socket.to(`board:${boardId}`).emit('drawing:point', evt);
  });

  socket.on('drawing:end', (evt) => {
    const { boardId } = evt || {};
    if (!boardId) return;
    socket.to(`board:${boardId}`).emit('drawing:end', evt);
  });

  socket.on('drawing:clear', (evt) => {
    const { boardId } = evt || {};
    if (!boardId) return;
    io.to(`board:${boardId}`).emit('drawing:clear', evt);
  });

  socket.on('chat:message', (msg) => {
    const boardId = msg?.boardId;
    if (!boardId || !msg?.text) return;
    const enriched = { id: uuidv4(), userId, text: String(msg.text).slice(0, 1000), timestamp: Date.now(), boardId };
    io.to(`board:${boardId}`).emit('chat:message', enriched);
  });
});

server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
