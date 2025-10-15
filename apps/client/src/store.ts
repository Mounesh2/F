import { create } from 'zustand';
import type { Stroke, Tool, ChatMessage } from './types';

interface BoardState {
  userId: string | null;
  boardId: string;
  tool: Tool;
  color: string;
  size: number;
  strokes: Stroke[];
  chat: ChatMessage[];
  setUserId: (id: string) => void;
  setBoardId: (id: string) => void;
  setTool: (tool: Tool) => void;
  setColor: (color: string) => void;
  setSize: (size: number) => void;
  setStrokes: (s: Stroke[]) => void;
  addStroke: (s: Stroke) => void;
  appendPointToStroke: (strokeId: string, point: { x: number; y: number }) => void;
  addChat: (m: ChatMessage) => void;
  clearBoard: () => void;
}

export const useBoardStore = create<BoardState>((set) => ({
  userId: null,
  boardId: 'main',
  tool: 'pen',
  color: '#111827',
  size: 4,
  strokes: [],
  chat: [],
  setUserId: (id) => set({ userId: id }),
  setBoardId: (id) => set({ boardId: id }),
  setTool: (tool) => set({ tool }),
  setColor: (color) => set({ color }),
  setSize: (size) => set({ size }),
  setStrokes: (s) => set({ strokes: s }),
  addStroke: (s) => set((st) => ({ strokes: [...st.strokes, s] })),
  appendPointToStroke: (strokeId, point) =>
    set((st) => {
      const index = st.strokes.findIndex((s) => s.id === strokeId);
      if (index === -1) return { strokes: st.strokes };
      const target = st.strokes[index];
      const updated: Stroke = { ...target, points: [...target.points, point] };
      const next = st.strokes.slice();
      next[index] = updated;
      return { strokes: next } as any;
    }),
  addChat: (m) => set((st) => ({ chat: [...st.chat, m] })),
  clearBoard: () => set({ strokes: [] }),
}));
