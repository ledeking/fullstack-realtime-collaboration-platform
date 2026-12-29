import type { TextOp } from './types.js';

function insertLength(op: TextOp): number {
  return op.type === 'insert' ? (op.text ?? '').length : 0;
}

function deleteLength(op: TextOp): number {
  return op.type === 'delete' ? (op.length ?? 0) : 0;
}

/**
 * Transform `op` so it can be applied after `against` has already been applied.
 * Tie-break concurrent inserts at the same index by clientId so every replica
 * converges on the same document.
 */
export function transformOp(op: TextOp, against: TextOp): TextOp {
  const next: TextOp = { ...op };

  if (against.type === 'insert') {
    const len = insertLength(against);
    if (op.type === 'insert') {
      if (
        against.index < op.index ||
        (against.index === op.index && against.clientId < op.clientId)
      ) {
        next.index = op.index + len;
      }
    } else if (against.index <= op.index) {
      next.index = op.index + len;
    }
    return next;
  }

  const delStart = against.index;
  const delEnd = against.index + deleteLength(against);

  if (op.type === 'insert') {
    if (op.index <= delStart) {
      return next;
    }
    if (op.index >= delEnd) {
      next.index = op.index - (delEnd - delStart);
      return next;
    }
    next.index = delStart;
    return next;
  }

  const opStart = op.index;
  const opEnd = op.index + deleteLength(op);

  if (opEnd <= delStart) {
    return next;
  }
  if (opStart >= delEnd) {
    next.index = opStart - (delEnd - delStart);
    return next;
  }

  const overlapStart = Math.max(opStart, delStart);
  const overlapEnd = Math.min(opEnd, delEnd);
  const overlap = Math.max(0, overlapEnd - overlapStart);
  const remaining = deleteLength(op) - overlap;

  next.index = opStart < delStart ? opStart : delStart;
  next.length = remaining;
  return next;
}

export function transformAgainstHistory(op: TextOp, history: TextOp[]): TextOp {
  return history.reduce((current, prior) => transformOp(current, prior), op);
}

export function applyTextOp(content: string, op: TextOp): string {
  if (op.type === 'insert') {
    const text = op.text ?? '';
    const index = clamp(op.index, 0, content.length);
    return content.slice(0, index) + text + content.slice(index);
  }

  const length = op.length ?? 0;
  const index = clamp(op.index, 0, content.length);
  const end = clamp(index + length, index, content.length);
  return content.slice(0, index) + content.slice(end);
}

export function isNoop(op: TextOp): boolean {
  if (op.type === 'insert') {
    return !op.text;
  }
  return !op.length || op.length <= 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Derive a single insert or delete from two document snapshots.
 * Used by the editor to turn textarea changes into OT operations.
 */
export function diffText(previous: string, next: string): TextOp | null {
  if (previous === next) {
    return null;
  }

  let start = 0;
  while (start < previous.length && start < next.length && previous[start] === next[start]) {
    start += 1;
  }

  let prevEnd = previous.length - 1;
  let nextEnd = next.length - 1;
  while (prevEnd >= start && nextEnd >= start && previous[prevEnd] === next[nextEnd]) {
    prevEnd -= 1;
    nextEnd -= 1;
  }

  const removed = previous.slice(start, prevEnd + 1);
  const inserted = next.slice(start, nextEnd + 1);

  if (removed && !inserted) {
    return {
      opId: '',
      clientId: '',
      type: 'delete',
      index: start,
      length: removed.length,
      baseVersion: 0,
    };
  }

  if (inserted && !removed) {
    return {
      opId: '',
      clientId: '',
      type: 'insert',
      index: start,
      text: inserted,
      baseVersion: 0,
    };
  }

  return {
    opId: '',
    clientId: '',
    type: 'delete',
    index: start,
    length: removed.length,
    baseVersion: 0,
  };
}

/** Split a replace (delete + insert) into sequential OT operations. */
export function diffToOps(previous: string, next: string): Array<Pick<TextOp, 'type' | 'index' | 'text' | 'length'>> {
  if (previous === next) {
    return [];
  }

  let start = 0;
  while (start < previous.length && start < next.length && previous[start] === next[start]) {
    start += 1;
  }

  let prevEnd = previous.length - 1;
  let nextEnd = next.length - 1;
  while (prevEnd >= start && nextEnd >= start && previous[prevEnd] === next[nextEnd]) {
    prevEnd -= 1;
    nextEnd -= 1;
  }

  const removed = previous.slice(start, prevEnd + 1);
  const inserted = next.slice(start, nextEnd + 1);
  const ops: Array<Pick<TextOp, 'type' | 'index' | 'text' | 'length'>> = [];

  if (removed) {
    ops.push({ type: 'delete', index: start, length: removed.length });
  }
  if (inserted) {
    ops.push({ type: 'insert', index: start, text: inserted });
  }
  return ops;
}

export function adjustCaret(caret: number, op: TextOp, localClientId: string): number {
  if (op.clientId === localClientId) {
    return caret;
  }

  if (op.type === 'insert') {
    const len = insertLength(op);
    if (op.index <= caret) {
      return caret + len;
    }
    return caret;
  }

  const start = op.index;
  const end = op.index + deleteLength(op);
  if (caret <= start) {
    return caret;
  }
  if (caret >= end) {
    return caret - (end - start);
  }
  return start;
}
