import { useEffect, useRef } from 'react';
import { getSocket, joinBoard } from '../socket';
import { useBoardStore } from '../store';
import type { Point, Stroke } from '../types';

function getCanvasScale(canvas: HTMLCanvasElement) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  return { ctx };
}

function drawSegment(ctx: CanvasRenderingContext2D, from: Point | null, to: Point, color: string, size: number, erase: boolean) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size;
  if (erase) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = color;
  }
  ctx.beginPath();
  if (from) ctx.moveTo(from.x, from.y);
  else ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.restore();
}

export default function Whiteboard() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastPointRef = useRef<Point | null>(null);
  const currentStrokeIdRef = useRef<string | null>(null);
  const remoteLastByStroke = useRef<Map<string, Point>>(new Map());

  const tool = useBoardStore((s) => s.tool);
  const color = useBoardStore((s) => s.color);
  const size = useBoardStore((s) => s.size);
  const boardId = useBoardStore((s) => s.boardId);
  const userId = useBoardStore((s) => s.userId);
  const strokes = useBoardStore((s) => s.strokes);
  const addStroke = useBoardStore((s) => s.addStroke);
  const appendPointToStroke = useBoardStore((s) => s.appendPointToStroke);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const { ctx } = getCanvasScale(canvas);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Redraw from stored strokes
    for (const stroke of strokes) {
      let prev: Point | null = null;
      for (const p of stroke.points) {
        drawSegment(ctx, prev, p, stroke.color, stroke.size, stroke.tool === 'eraser');
        prev = p;
      }
    }
  }, [strokes]);

  useEffect(() => {
    const onResize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const { ctx } = getCanvasScale(canvas);
      // Redraw on resize
      let prev: Point | null = null;
      for (const stroke of strokes) {
        prev = null;
        for (const p of stroke.points) {
          drawSegment(ctx, prev, p, stroke.color, stroke.size, stroke.tool === 'eraser');
          prev = p;
        }
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [strokes]);

  useEffect(() => {
    const socket = getSocket();
    joinBoard(boardId);

    const handleBegin = (evt: any) => {
      const sId: string = evt?.id;
      if (!sId) return;
      // Add a corresponding stroke in local state for remote drawer
      addStroke({
        id: sId,
        userId: evt?.userId || 'remote',
        tool: evt?.tool || 'pen',
        color: evt?.color || '#111827',
        size: evt?.size || 4,
        points: [evt?.point].filter(Boolean),
        createdAt: Date.now(),
      });
      // Remember last remote point for segment drawing
      remoteLastByStroke.current.set(sId, evt.point);
    };
    const handlePoint = (evt: any) => {
      const sId: string = evt?.id;
      if (!sId) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const prev = remoteLastByStroke.current.get(sId) || null;
      drawSegment(
        ctx,
        prev,
        evt.point,
        evt.color || '#111827',
        evt.size || 4,
        evt.tool === 'eraser'
      );
      // Update local stroke state for consistency
      appendPointToStroke(sId, evt.point);
      remoteLastByStroke.current.set(sId, evt.point);
    };
    const handleEnd = (evt: any) => {
      const sId: string = evt?.id;
      if (!sId) return;
      remoteLastByStroke.current.delete(sId);
    };
    const handleClear = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const { ctx } = getCanvasScale(canvas);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    socket.on('drawing:begin', handleBegin);
    socket.on('drawing:point', handlePoint);
    socket.on('drawing:end', handleEnd);
    socket.on('drawing:clear', handleClear);

    return () => {
      socket.off('drawing:begin', handleBegin);
      socket.off('drawing:point', handlePoint);
      socket.off('drawing:end', handleEnd);
      socket.off('drawing:clear', handleClear);
    };
  }, [boardId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    getCanvasScale(canvas);
  }, []);

  useEffect(() => {
    // Ensure we joined correct room if boardId changes
    joinBoard(boardId);
  }, [boardId]);

  const onPointerDown: React.PointerEventHandler<HTMLCanvasElement> = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    const point: Point = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    lastPointRef.current = point;
    const strokeId = crypto.randomUUID();
    currentStrokeIdRef.current = strokeId;
    const stroke: Stroke = {
      id: strokeId,
      userId: userId || 'anon',
      tool,
      color,
      size,
      points: [point],
      createdAt: Date.now(),
    };
    addStroke(stroke);
    const socket = getSocket();
    socket.emit('drawing:begin', { id: strokeId, boardId, tool: stroke.tool, color: stroke.color, size: stroke.size, point });
  };

  const onPointerMove: React.PointerEventHandler<HTMLCanvasElement> = (e) => {
    if (!lastPointRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const current: Point = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawSegment(ctx, lastPointRef.current, current, color, size, tool === 'eraser');
    const socket = getSocket();
    const activeStrokeId = currentStrokeIdRef.current;
    if (activeStrokeId) {
      appendPointToStroke(activeStrokeId, current);
    }
    socket.emit('drawing:point', { id: activeStrokeId, boardId, tool, color, size, point: current });
    lastPointRef.current = current;
  };

  const onPointerUp: React.PointerEventHandler<HTMLCanvasElement> = () => {
    if (!lastPointRef.current) return;
    lastPointRef.current = null;
    const socket = getSocket();
    const activeStrokeId = currentStrokeIdRef.current;
    socket.emit('drawing:end', { id: activeStrokeId, boardId });
    currentStrokeIdRef.current = null;
  };

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        style={{ width: '100%', height: '100%', touchAction: 'none', background: '#ffffff' }}
      />
    </div>
  );
}
