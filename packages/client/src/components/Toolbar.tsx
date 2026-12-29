import { CANVAS_TOOLS, type CanvasTool } from '@demo/shared';

interface Props {
  tool: CanvasTool;
  color: string;
  onTool: (tool: CanvasTool) => void;
  onColor: (color: string) => void;
  onClear: () => void;
}

const LABELS: Record<CanvasTool, string> = {
  select: 'Select',
  pen: 'Pen',
  rectangle: 'Rect',
  ellipse: 'Ellipse',
  line: 'Line',
  arrow: 'Arrow',
  sticky: 'Note',
  eraser: 'Erase',
};

const SWATCHES = ['#E8EEF7', '#F97316', '#22C55E', '#38BDF8', '#A78BFA', '#F472B6', '#FACC15', '#FB7185'];

export function Toolbar({ tool, color, onTool, onColor, onClear }: Props) {
  return (
    <div className="toolbar">
      {CANVAS_TOOLS.map((item) => (
        <button
          key={item}
          className={item === tool ? 'active' : ''}
          onClick={() => onTool(item)}
          type="button"
        >
          {LABELS[item]}
        </button>
      ))}
      <div className="swatches">
        {SWATCHES.map((swatch) => (
          <button
            key={swatch}
            type="button"
            className={`swatch ${swatch === color ? 'active' : ''}`}
            style={{ background: swatch }}
            onClick={() => onColor(swatch)}
            aria-label={`Color ${swatch}`}
          />
        ))}
      </div>
      <button type="button" className="danger" onClick={onClear}>
        Clear board
      </button>
    </div>
  );
}
