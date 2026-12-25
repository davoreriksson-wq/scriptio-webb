import React, { useCallback, useEffect, useRef } from 'react';
import {
  ArrowUpRight,
  Eraser,
  Highlighter,
  Minus,
  PenTool,
  Pencil,
  Square,
} from 'lucide-react';
import {
  getAspectDimensions,
  LOGICAL_CANVAS_HEIGHT,
  LOGICAL_CANVAS_WIDTH,
  renderFrameToCanvas,
} from '../lib/sketchRenderer';
import {
  generateSafeId,
  sanitizeStrokes,
  type AspectRatio,
  type GuideOverlay,
  type SketchStroke,
  type StrokeTool,
} from '../types/storyboard';

export const CANVAS_TOOLS: {
  id: StrokeTool;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'pen', label: 'Ink', hint: 'Crisp storyboard pen', icon: PenTool },
  { id: 'pencil', label: 'Pencil', hint: 'Soft rough sketch', icon: Pencil },
  { id: 'marker', label: 'Shade', hint: 'Translucent shadow fill', icon: Highlighter },
  { id: 'line', label: 'Line', hint: 'Straight perspective line', icon: Minus },
  { id: 'arrow', label: 'Motion', hint: 'Camera or actor movement', icon: ArrowUpRight },
  { id: 'rect', label: 'Box', hint: 'Framing & blocking box', icon: Square },
  { id: 'eraser', label: 'Erase', hint: 'Remove ink strokes', icon: Eraser },
];

export const INK_SWATCHES = [
  { hex: '#0F172A', label: 'Ink Black' },
  { hex: '#475569', label: 'Graphite' },
  { hex: '#DC3B24', label: 'Director Red' },
  { hex: '#2563EB', label: 'Blueprint Blue' },
  { hex: '#D97706', label: 'Lamp Amber' },
  { hex: '#F8FAFC', label: 'Chalk White' },
];

export const PAPER_SWATCHES = [
  { hex: '#FFFFFF', label: 'White Paper' },
  { hex: '#F1F5F9', label: 'Cool Board' },
  { hex: '#11161D', label: 'Night Slate' },
];

export const BRUSH_SIZES = [
  { label: 'Fine', value: 2.5 },
  { label: 'Std', value: 4.5 },
  { label: 'Bold', value: 9 },
  { label: 'Wide', value: 22 },
];

export const GUIDE_OPTIONS: { id: GuideOverlay; label: string }[] = [
  { id: 'none', label: 'No Grid' },
  { id: 'thirds', label: 'Rule of Thirds' },
  { id: 'golden', label: 'Golden Ratio' },
  { id: 'safe', label: 'Safe Margins' },
  { id: 'crosshair', label: 'Center Cross' },
];

interface FrameCanvasEditorProps {
  frameId: string;
  strokes: SketchStroke[];
  backgroundColor: string;
  aspectRatio: AspectRatio;
  previousFrameStrokes?: SketchStroke[];
  tool: StrokeTool;
  color: string;
  brushSize: number;
  guide: GuideOverlay;
  onionSkin: boolean;
  readOnly?: boolean;
  onChangeStrokes: (nextStrokes: SketchStroke[]) => void;
}

export const FrameCanvasEditor: React.FC<FrameCanvasEditorProps> = ({
  frameId,
  strokes,
  backgroundColor,
  aspectRatio,
  previousFrameStrokes,
  tool,
  color,
  brushSize,
  guide,
  onionSkin,
  readOnly = false,
  onChangeStrokes,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<SketchStroke | null>(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    activeStrokeRef.current = null;
    isDrawingRef.current = false;
  }, [frameId]);

  const dims = getAspectDimensions(aspectRatio);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderFrameToCanvas(canvas, strokes, {
      backgroundColor: backgroundColor || '#FFFFFF',
      guide,
      onionSkinStrokes: onionSkin ? previousFrameStrokes : undefined,
      activeStroke: activeStrokeRef.current,
    });
  }, [strokes, backgroundColor, guide, onionSkin, previousFrameStrokes]);

  useEffect(() => {
    redraw();
  }, [redraw, aspectRatio]);

  const getLogicalPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const canvas = canvasRef.current;
    if (!canvas) return [0, 0];
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * LOGICAL_CANVAS_WIDTH;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * LOGICAL_CANVAS_HEIGHT;
    return [
      Math.max(0, Math.min(LOGICAL_CANVAS_WIDTH, Math.round(nx * 10) / 10)),
      Math.max(0, Math.min(LOGICAL_CANVAS_HEIGHT, Math.round(ny * 10) / 10)),
    ];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const [x, y] = getLogicalPoint(e);
    const pressureFactor = e.pointerType === 'pen' && e.pressure > 0 ? 0.65 + e.pressure * 0.7 : 1;

    let strokeOpacity = 1;
    let effectiveWidth = brushSize * pressureFactor;
    if (tool === 'pencil') {
      strokeOpacity = 0.65;
      effectiveWidth = Math.max(1.8, brushSize * 0.72 * pressureFactor);
    } else if (tool === 'marker') {
      strokeOpacity = 0.28;
      effectiveWidth = Math.max(14, brushSize * 2.6);
    } else if (tool === 'eraser') {
      strokeOpacity = 1;
      effectiveWidth = Math.max(12, brushSize * 2.8);
    }

    activeStrokeRef.current = {
      id: generateSafeId('st'),
      tool,
      color,
      width: Math.round(effectiveWidth * 10) / 10,
      opacity: strokeOpacity,
      points: [x, y],
    };
    isDrawingRef.current = true;
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current || readOnly) return;
    const [x, y] = getLogicalPoint(e);
    const current = activeStrokeRef.current;

    if (current.tool === 'line' || current.tool === 'rect' || current.tool === 'arrow') {
      current.points = [current.points[0], current.points[1], x, y];
    } else {
      const len = current.points.length;
      const lastX = current.points[len - 2];
      const lastY = current.points[len - 1];
      if (Math.hypot(x - lastX, y - lastY) >= 2.2) {
        current.points.push(x, y);
      }
    }
    redraw();
  };

  const finishStroke = () => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const committed = activeStrokeRef.current;
    activeStrokeRef.current = null;
    isDrawingRef.current = false;

    const next = sanitizeStrokes([...strokes, committed]);
    onChangeStrokes(next);
  };

  return (
    <div
      className="relative w-full h-full flex items-center justify-center min-h-0"
      style={{
        maxWidth: aspectRatio === '9:16' ? '380px' : aspectRatio === '1:1' ? '600px' : '980px',
      }}
    >
      <div
        className="relative max-w-full max-h-full overflow-hidden rounded-lg shadow-[0_6px_28px_rgba(0,0,0,0.12)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.45)] ring-1 ring-black/8 dark:ring-white/10"
        style={{
          aspectRatio: `${dims.width} / ${dims.height}`,
          width: aspectRatio === '9:16' ? 'auto' : '100%',
          height: aspectRatio === '9:16' ? '100%' : 'auto',
        }}
      >
        <canvas
          ref={canvasRef}
          width={dims.width * 1.5}
          height={dims.height * 1.5}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className={`w-full h-full block touch-canvas ${
            readOnly ? 'cursor-default' : tool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'
          }`}
        />
        {readOnly && (
          <div className="absolute inset-x-0 bottom-0 px-3 py-1.5 bg-black/70 text-white text-xs text-center">
            Storyboard locked — duplicate to continue sketching.
          </div>
        )}
      </div>
    </div>
  );
};
