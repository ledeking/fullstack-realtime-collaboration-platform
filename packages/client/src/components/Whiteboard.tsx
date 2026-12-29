import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  DEFAULT_STROKE_WIDTH,
  STICKY_SIZE,
  createId,
  type CanvasObject,
  type CanvasOp,
  type CanvasTool,
  type Point,
  type PresenceState,
} from '@demo/shared';

interface Props {
  objects: CanvasObject[];
  tool: CanvasTool;
  color: string;
  userId: string;
  others: PresenceState[];
  onOp: (op: CanvasOp) => void;
  onCursor: (cursor: Point | null) => void;
  onSelect: (objectId: string | null) => void;
}

interface Draft {
  object: CanvasObject;
}

export function Whiteboard({ objects, tool, color, userId, others, onOp, onCursor, onSelect }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const drawingRef = useRef(false);
  const lastCursorSent = useRef(0);

  const updateDraft = (next: Draft | null) => {
    draftRef.current = next;
    setDraft(next);
  };

  const selected = useMemo(
    () => objects.find((item) => item.id === selectedId) ?? null,
    [objects, selectedId],
  );

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(() => {
      setSize({ width: wrap.clientWidth, height: wrap.clientHeight });
    });
    observer.observe(wrap);
    setSize({ width: wrap.clientWidth, height: wrap.clientHeight });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(ctx, size, objects, draft?.object ?? null, selectedId, others);
  }, [size, objects, draft, selectedId, others]);

  const pointFromEvent = (event: PointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const hitTest = (point: Point): CanvasObject | null => {
    for (let i = objects.length - 1; i >= 0; i -= 1) {
      if (contains(objects[i], point)) return objects[i];
    }
    return null;
  };

  const commit = (object: CanvasObject) => {
    onOp({ kind: 'upsert', object: { ...object, version: object.version + 1, updatedAt: Date.now() } });
  };

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointFromEvent(event);
    drawingRef.current = true;

    if (tool === 'select') {
      const hit = hitTest(point);
      setSelectedId(hit?.id ?? null);
      onSelect(hit?.id ?? null);
      if (hit) {
        dragRef.current = { id: hit.id, dx: point.x - hit.x, dy: point.y - hit.y };
      }
      return;
    }

    if (tool === 'eraser') {
      const hit = hitTest(point);
      if (hit) onOp({ kind: 'delete', objectId: hit.id, version: hit.version + 1 });
      return;
    }

    if (tool === 'sticky') {
      const object = baseObject('sticky', point.x, point.y, userId, color);
      object.width = STICKY_SIZE.width;
      object.height = STICKY_SIZE.height;
      object.fill = '#FDE68A';
      object.stroke = '#B45309';
      object.text = 'Note';
      commit(object);
      setSelectedId(object.id);
      onSelect(object.id);
      drawingRef.current = false;
      return;
    }

    const type = tool === 'pen' ? 'pen' : tool;
    const object = baseObject(type, point.x, point.y, userId, color);
    if (type === 'pen') object.points = [{ x: 0, y: 0 }];
    updateDraft({ object });
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = pointFromEvent(event);
    const now = Date.now();
    if (now - lastCursorSent.current > 32) {
      lastCursorSent.current = now;
      onCursor(point);
    }

    if (!drawingRef.current) return;

    if (tool === 'select' && dragRef.current) {
      const current = objects.find((item) => item.id === dragRef.current?.id);
      if (!current) return;
      const next = {
        ...current,
        x: point.x - dragRef.current.dx,
        y: point.y - dragRef.current.dy,
      };
      updateDraft({ object: next });
      return;
    }

    if (tool === 'eraser') {
      const hit = hitTest(point);
      if (hit) onOp({ kind: 'delete', objectId: hit.id, version: hit.version + 1 });
      return;
    }

    const currentDraft = draftRef.current;
    if (!currentDraft) return;
    const next = { ...currentDraft.object };
    if (next.type === 'pen') {
      const points = [...(next.points ?? []), { x: point.x - next.x, y: point.y - next.y }];
      next.points = points;
      const xs = points.map((item) => item.x);
      const ys = points.map((item) => item.y);
      next.width = Math.max(...xs) - Math.min(...xs) || 1;
      next.height = Math.max(...ys) - Math.min(...ys) || 1;
    } else {
      next.width = point.x - next.x;
      next.height = point.y - next.y;
    }
    updateDraft({ object: next });
  };

  const onPointerUp = () => {
    const currentDraft = draftRef.current;
    if (!drawingRef.current && !currentDraft && !dragRef.current) return;
    drawingRef.current = false;
    if (tool === 'select' && currentDraft && dragRef.current) {
      commit(currentDraft.object);
    } else if (currentDraft && tool !== 'select') {
      const object = normalize(currentDraft.object);
      if (Math.abs(object.width) > 2 || Math.abs(object.height) > 2 || object.type === 'pen') {
        commit(object);
      }
    }
    updateDraft(null);
    dragRef.current = null;
  };

  return (
    <div className="whiteboard" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => {
          onCursor(null);
          onPointerUp();
        }}
      />
      {selected?.type === 'sticky' ? (
        <textarea
          className="sticky-editor"
          style={{ left: selected.x, top: selected.y, width: selected.width, height: selected.height }}
          value={selected.text ?? ''}
          onChange={(event) => commit({ ...selected, text: event.target.value })}
        />
      ) : null}
    </div>
  );
}

function baseObject(
  type: CanvasObject['type'],
  x: number,
  y: number,
  userId: string,
  color: string,
): CanvasObject {
  return {
    id: createId('obj'),
    type,
    x,
    y,
    width: 0,
    height: 0,
    stroke: color,
    fill: type === 'rectangle' || type === 'ellipse' ? `${color}33` : 'transparent',
    strokeWidth: DEFAULT_STROKE_WIDTH,
    rotation: 0,
    createdBy: userId,
    updatedAt: Date.now(),
    version: 0,
  };
}

function normalize(object: CanvasObject): CanvasObject {
  if (object.type === 'pen' || object.type === 'line' || object.type === 'arrow') {
    return object;
  }
  const x = object.width < 0 ? object.x + object.width : object.x;
  const y = object.height < 0 ? object.y + object.height : object.y;
  return { ...object, x, y, width: Math.abs(object.width), height: Math.abs(object.height) };
}

function contains(object: CanvasObject, point: Point): boolean {
  if (object.type === 'pen' && object.points) {
    return object.points.some((item) => {
      const dx = object.x + item.x - point.x;
      const dy = object.y + item.y - point.y;
      return dx * dx + dy * dy < 64;
    });
  }
  const box = bounds(object);
  return point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h;
}

function bounds(object: CanvasObject) {
  if (object.type === 'line' || object.type === 'arrow') {
    const x = Math.min(object.x, object.x + object.width);
    const y = Math.min(object.y, object.y + object.height);
    return { x, y, w: Math.abs(object.width) || 8, h: Math.abs(object.height) || 8 };
  }
  return { x: object.x, y: object.y, w: object.width || 8, h: object.height || 8 };
}

function paint(
  ctx: CanvasRenderingContext2D,
  size: { width: number; height: number },
  objects: CanvasObject[],
  draft: CanvasObject | null,
  selectedId: string | null,
  others: PresenceState[],
) {
  ctx.clearRect(0, 0, size.width, size.height);
  ctx.fillStyle = '#10151d';
  ctx.fillRect(0, 0, size.width, size.height);
  drawGrid(ctx, size);

  for (const object of objects) {
    drawObject(ctx, object, object.id === selectedId);
  }
  if (draft) drawObject(ctx, draft, true);

  for (const person of others) {
    if (!person.cursor || person.view !== 'board') continue;
    drawCursor(ctx, person);
  }
}

function drawGrid(ctx: CanvasRenderingContext2D, size: { width: number; height: number }) {
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let x = 0; x < size.width; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size.height);
    ctx.stroke();
  }
  for (let y = 0; y < size.height; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size.width, y);
    ctx.stroke();
  }
}

function drawObject(ctx: CanvasRenderingContext2D, object: CanvasObject, selected: boolean) {
  ctx.save();
  ctx.lineWidth = object.strokeWidth;
  ctx.strokeStyle = object.stroke;
  ctx.fillStyle = object.fill;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (object.type === 'pen' && object.points?.length) {
    ctx.beginPath();
    ctx.moveTo(object.x + object.points[0].x, object.y + object.points[0].y);
    for (const point of object.points.slice(1)) {
      ctx.lineTo(object.x + point.x, object.y + point.y);
    }
    ctx.stroke();
  } else if (object.type === 'rectangle') {
    ctx.beginPath();
    ctx.rect(object.x, object.y, object.width, object.height);
    ctx.fill();
    ctx.stroke();
  } else if (object.type === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(
      object.x + object.width / 2,
      object.y + object.height / 2,
      Math.abs(object.width / 2),
      Math.abs(object.height / 2),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();
  } else if (object.type === 'line' || object.type === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(object.x, object.y);
    ctx.lineTo(object.x + object.width, object.y + object.height);
    ctx.stroke();
    if (object.type === 'arrow') {
      drawArrowHead(ctx, object);
    }
  } else if (object.type === 'sticky') {
    ctx.fillStyle = object.fill;
    ctx.strokeStyle = object.stroke;
    roundRect(ctx, object.x, object.y, object.width, object.height, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1f2933';
    ctx.font = '14px "IBM Plex Sans", sans-serif';
    wrapText(ctx, object.text ?? '', object.x + 12, object.y + 24, object.width - 24, 18);
  }

  if (selected) {
    const box = bounds(object);
    ctx.strokeStyle = '#F8FAFC';
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(box.x - 4, box.y - 4, box.w + 8, box.h + 8);
  }
  ctx.restore();
}

function drawArrowHead(ctx: CanvasRenderingContext2D, object: CanvasObject) {
  const angle = Math.atan2(object.height, object.width);
  const x = object.x + object.width;
  const y = object.y + object.height;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 12 * Math.cos(angle - 0.4), y - 12 * Math.sin(angle - 0.4));
  ctx.lineTo(x - 12 * Math.cos(angle + 0.4), y - 12 * Math.sin(angle + 0.4));
  ctx.closePath();
  ctx.fillStyle = object.stroke;
  ctx.fill();
}

function drawCursor(ctx: CanvasRenderingContext2D, person: PresenceState) {
  if (!person.cursor) return;
  const { x, y } = person.cursor;
  ctx.save();
  ctx.fillStyle = person.color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 12, y + 4);
  ctx.lineTo(x + 4, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.font = '12px "IBM Plex Sans", sans-serif';
  const label = person.displayName;
  const width = ctx.measureText(label).width + 10;
  ctx.fillRect(x + 10, y + 12, width, 18);
  ctx.fillStyle = '#0b0f14';
  ctx.fillText(label, x + 15, y + 25);
  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const words = text.split(/\s+/);
  let line = '';
  let cursorY = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cursorY);
}
