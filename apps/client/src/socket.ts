import { io, Socket } from 'socket.io-client';

const SERVER_URL = (import.meta as any).env?.VITE_SERVER_URL || 'http://localhost:4000';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(SERVER_URL, {
      withCredentials: true,
      transports: ['websocket'],
    });
  }
  return socket;
}

export function joinBoard(boardId: string) {
  getSocket().emit('board:join', { boardId });
}
