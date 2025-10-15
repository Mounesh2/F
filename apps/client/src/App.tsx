import { useEffect } from 'react';
import './App.css';
import Whiteboard from './components/Whiteboard';
import { useBoardStore } from './store';
import { getSocket } from './socket';
import { getSession, loadBoard, saveBoard } from './api';

function Toolbar() {
  const tool = useBoardStore((s) => s.tool);
  const color = useBoardStore((s) => s.color);
  const size = useBoardStore((s) => s.size);
  const setTool = useBoardStore((s) => s.setTool);
  const setColor = useBoardStore((s) => s.setColor);
  const setSize = useBoardStore((s) => s.setSize);
  const strokes = useBoardStore((s) => s.strokes);
  const boardId = useBoardStore((s) => s.boardId);

  return (
    <div style={{ display: 'flex', gap: 8, padding: 8, borderBottom: '1px solid #e5e7eb' }}>
      <button onClick={() => setTool('pen')} style={{ fontWeight: tool === 'pen' ? 700 : 400 }}>Pen</button>
      <button onClick={() => setTool('eraser')} style={{ fontWeight: tool === 'eraser' ? 700 : 400 }}>Eraser</button>
      <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
      <input type="range" min={1} max={24} value={size} onChange={(e) => setSize(parseInt(e.target.value, 10))} />
      <button onClick={() => saveBoard(boardId, strokes)}>Save</button>
    </div>
  );
}

function App() {
  const setUserId = useBoardStore((s) => s.setUserId);
  const setStrokes = useBoardStore((s) => s.setStrokes);
  const boardId = useBoardStore((s) => s.boardId);

  useEffect(() => {
    (async () => {
      try {
        const { userId } = await getSession();
        setUserId(userId);
      } catch {}
    })();
  }, [setUserId]);

  useEffect(() => {
    (async () => {
      try {
        const data = await loadBoard(boardId);
        setStrokes(data.strokes || []);
      } catch {}
    })();
  }, [boardId, setStrokes]);

  useEffect(() => {
    const socket = getSocket();
    // No-op: ensure connection established early
    return () => {
      socket.disconnect();
    };
  }, []);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gridTemplateRows: '48px 1fr', height: '100vh' }}>
      <div style={{ gridColumn: '1 / span 2', gridRow: 1 }}>
        <Toolbar />
      </div>
      <div style={{ gridColumn: 1, gridRow: 2 }}>
        <Whiteboard />
      </div>
      <div style={{ gridColumn: 2, gridRow: 2, borderLeft: '1px solid #e5e7eb', display: 'flex', flexDirection: 'column' }}>
        <ChatSidebar />
      </div>
    </div>
  );
}

function ChatSidebar() {
  const messages = useBoardStore((s) => s.chat);
  const addChat = useBoardStore((s) => s.addChat);
  const boardId = useBoardStore((s) => s.boardId);
  const userId = useBoardStore((s) => s.userId) || 'anon';

  useEffect(() => {
    const socket = getSocket();
    const handler = (msg: any) => addChat(msg);
    socket.on('chat:message', handler);
    return () => { socket.off('chat:message', handler); };
  }, [addChat]);

  const onSend: React.FormEventHandler<HTMLFormElement> = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const input = form.elements.namedItem('text') as HTMLInputElement;
    const text = input.value.trim();
    if (!text) return;
    getSocket().emit('chat:message', { boardId, text, userId });
    input.value = '';
  };

  return (
    <div style={{ display: 'flex', flex: 1, flexDirection: 'column' }}>
      <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
        {messages.map((m) => (
          <div key={m.id} style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 12, color: '#6b7280' }}>{m.userId} · {new Date(m.timestamp).toLocaleTimeString()}</div>
            <div>{m.text}</div>
          </div>
        ))}
      </div>
      <form onSubmit={onSend} style={{ display: 'flex', gap: 8, padding: 8 }}>
        <input name="text" placeholder="Type a message" style={{ flex: 1 }} />
        <button type="submit">Send</button>
      </form>
    </div>
  );
}

export default App
