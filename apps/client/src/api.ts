import type { Stroke } from './types';

const SERVER_URL = (import.meta as any).env?.VITE_SERVER_URL || 'http://localhost:4000';

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${SERVER_URL}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getSession(): Promise<{ userId: string }>
{ return http('/api/session'); }

export async function loadBoard(boardId: string): Promise<{ boardId: string; strokes: Stroke[] }>
{ return http(`/api/boards/${encodeURIComponent(boardId)}`); }

export async function saveBoard(boardId: string, strokes: Stroke[]): Promise<{ ok: boolean }>
{ return http(`/api/boards/${encodeURIComponent(boardId)}/save`, { method: 'POST', body: JSON.stringify({ strokes }) }); }
