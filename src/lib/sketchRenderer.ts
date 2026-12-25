import type { AspectRatio, GuideOverlay, SketchStroke } from '../types/storyboard';

export const LOGICAL_CANVAS_WIDTH = 800;
export const LOGICAL_CANVAS_HEIGHT = 450;

export function getAspectDimensions(aspectRatio: AspectRatio): { width: number; height: number } {
  switch (aspectRatio) {
    case '2.39:1':
      return { width: 800, height: 335 };
    case '4:3':
      return { width: 800, height: 600 };
    case '9:16':
      return { width: 450, height: 800 };
    case '1:1':
      return { width: 600, height: 600 };
    case '16:9':
    default:
      return { width: 800, height: 450 };
  }
}

function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: SketchStroke,
  scaleX: number,
  scaleY: number,
  bgColor: string,
  opacityMultiplier = 1
) {
  const pts = stroke.points;
  if (!pts || pts.length < 2) return;

  ctx.save();
  const avgScale = (scaleX + scaleY) / 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = Math.min(1, Math.max(0.05, stroke.opacity * opacityMultiplier));
  ctx.strokeStyle = stroke.tool === 'eraser' ? bgColor : stroke.color;
  ctx.fillStyle = stroke.tool === 'eraser' ? bgColor : stroke.color;
  ctx.lineWidth = Math.max(1, stroke.width * avgScale);

  if (stroke.tool === 'marker') {
    ctx.lineCap = 'square';
    ctx.globalCompositeOperation = 'source-over';
  }

  if (stroke.tool === 'rect' && pts.length >= 4) {
    const x1 = pts[0] * scaleX;
    const y1 = pts[1] * scaleY;
    const x2 = pts[pts.length - 2] * scaleX;
    const y2 = pts[pts.length - 1] * scaleY;
    ctx.strokeRect(
      Math.min(x1, x2),
      Math.min(y1, y2),
      Math.abs(x2 - x1),
      Math.abs(y2 - y1)
    );
    ctx.restore();
    return;
  }

  if (stroke.tool === 'line' && pts.length >= 4) {
    const x1 = pts[0] * scaleX;
    const y1 = pts[1] * scaleY;
    const x2 = pts[pts.length - 2] * scaleX;
    const y2 = pts[pts.length - 1] * scaleY;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (stroke.tool === 'arrow' && pts.length >= 4) {
    const x1 = pts[0] * scaleX;
    const y1 = pts[1] * scaleY;
    const x2 = pts[pts.length - 2] * scaleX;
    const y2 = pts[pts.length - 1] * scaleY;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLen = Math.max(12 * avgScale, ctx.lineWidth * 3.8);

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(
      x2 - headLen * Math.cos(angle - Math.PI / 6),
      y2 - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.moveTo(x2, y2);
    ctx.lineTo(
      x2 - headLen * Math.cos(angle + Math.PI / 6),
      y2 - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Freehand smooth quadratic curve rendering (pen, pencil, marker, eraser)
  ctx.beginPath();
  if (pts.length === 2) {
    ctx.arc(pts[0] * scaleX, pts[1] * scaleY, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(pts[0] * scaleX, pts[1] * scaleY);
    for (let i = 2; i < pts.length - 2; i += 2) {
      const xc = ((pts[i] + pts[i + 2]) / 2) * scaleX;
      const yc = ((pts[i + 1] + pts[i + 3]) / 2) * scaleY;
      ctx.quadraticCurveTo(pts[i] * scaleX, pts[i + 1] * scaleY, xc, yc);
    }
    const lastIdx = pts.length - 2;
    ctx.lineTo(pts[lastIdx] * scaleX, pts[lastIdx + 1] * scaleY);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawGuideOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  guide: GuideOverlay,
  bgColor: string
) {
  if (guide === 'none') return;

  const isDarkBg = isColorDark(bgColor);
  ctx.save();
  ctx.strokeStyle = isDarkBg ? 'rgba(255, 255, 255, 0.22)' : 'rgba(17, 17, 17, 0.18)';
  ctx.lineWidth = Math.max(1, width / 650);
  ctx.setLineDash([6, 6]);

  if (guide === 'thirds') {
    ctx.beginPath();
    ctx.moveTo(width / 3, 0);
    ctx.lineTo(width / 3, height);
    ctx.moveTo((width * 2) / 3, 0);
    ctx.lineTo((width * 2) / 3, height);
    ctx.moveTo(0, height / 3);
    ctx.lineTo(width, height / 3);
    ctx.moveTo(0, (height * 2) / 3);
    ctx.lineTo(width, (height * 2) / 3);
    ctx.stroke();
  } else if (guide === 'golden') {
    const phi = 0.382;
    ctx.beginPath();
    ctx.moveTo(width * phi, 0);
    ctx.lineTo(width * phi, height);
    ctx.moveTo(width * (1 - phi), 0);
    ctx.lineTo(width * (1 - phi), height);
    ctx.moveTo(0, height * phi);
    ctx.lineTo(width, height * phi);
    ctx.moveTo(0, height * (1 - phi));
    ctx.lineTo(width, height * (1 - phi));
    ctx.stroke();
  } else if (guide === 'safe') {
    // Action safe (90%) and Title safe (80%)
    ctx.strokeRect(width * 0.05, height * 0.05, width * 0.9, height * 0.9);
    ctx.setLineDash([3, 4]);
    ctx.strokeRect(width * 0.1, height * 0.1, width * 0.8, height * 0.8);
  } else if (guide === 'crosshair') {
    ctx.beginPath();
    ctx.moveTo(width / 2, 0);
    ctx.lineTo(width / 2, height);
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, Math.min(width, height) * 0.12, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export function isColorDark(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45;
}

export function renderFrameToCanvas(
  canvas: HTMLCanvasElement,
  strokes: SketchStroke[],
  options: {
    backgroundColor: string;
    guide?: GuideOverlay;
    onionSkinStrokes?: SketchStroke[];
    activeStroke?: SketchStroke | null;
  }
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const width = canvas.width;
  const height = canvas.height;
  const scaleX = width / LOGICAL_CANVAS_WIDTH;
  const scaleY = height / LOGICAL_CANVAS_HEIGHT;

  // Fill paper background
  ctx.fillStyle = options.backgroundColor || '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Onion skinning (previous frame ghost at low opacity)
  if (options.onionSkinStrokes && options.onionSkinStrokes.length > 0) {
    for (const s of options.onionSkinStrokes) {
      if (s.tool === 'eraser') continue;
      drawStroke(ctx, s, scaleX, scaleY, options.backgroundColor, 0.18);
    }
  }

  // Committed strokes
  for (const s of strokes) {
    drawStroke(ctx, s, scaleX, scaleY, options.backgroundColor, 1);
  }

  // Active in-progress stroke
  if (options.activeStroke) {
    drawStroke(ctx, options.activeStroke, scaleX, scaleY, options.backgroundColor, 1);
  }

  // Composition guide overlay
  if (options.guide && options.guide !== 'none') {
    drawGuideOverlay(ctx, width, height, options.guide, options.backgroundColor);
  }
}

export function renderFrameToDataUrl(
  strokes: SketchStroke[],
  backgroundColor: string,
  aspectRatio: AspectRatio,
  includeGrid = false,
  pixelWidth = 960
): string {
  const dims = getAspectDimensions(aspectRatio);
  const ratio = dims.height / dims.width;
  const canvas = document.createElement('canvas');
  canvas.width = pixelWidth;
  canvas.height = Math.round(pixelWidth * ratio);

  renderFrameToCanvas(canvas, strokes, {
    backgroundColor,
    guide: includeGrid ? 'thirds' : 'none',
  });

  return canvas.toDataURL('image/png');
}
