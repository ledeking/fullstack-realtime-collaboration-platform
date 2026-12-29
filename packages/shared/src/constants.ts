export const APP_NAME = 'Realtime Collaboration Platform';

export const ROOM_CODE_LENGTH = 6;
export const MAX_DISPLAY_NAME = 32;
export const MAX_ROOM_NAME = 48;
export const MAX_CHAT_LENGTH = 2000;
export const MAX_NOTE_LENGTH = 100_000;
export const MAX_STICKY_TEXT = 500;
export const MAX_CANVAS_OBJECTS = 2000;
export const MAX_CHAT_HISTORY = 200;
export const MAX_OP_HISTORY = 500;

export const PRESENCE_COLORS = [
  '#F97316',
  '#22C55E',
  '#38BDF8',
  '#A78BFA',
  '#F472B6',
  '#FACC15',
  '#2DD4BF',
  '#FB7185',
  '#818CF8',
  '#4ADE80',
] as const;

export const CANVAS_TOOLS = [
  'select',
  'pen',
  'rectangle',
  'ellipse',
  'line',
  'arrow',
  'sticky',
  'eraser',
] as const;

export const DEFAULT_STROKE = '#E8EEF7';
export const DEFAULT_FILL = 'transparent';
export const DEFAULT_STROKE_WIDTH = 2;
export const STICKY_SIZE = { width: 180, height: 140 };
