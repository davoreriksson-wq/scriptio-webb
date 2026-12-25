export type AspectRatio = '16:9' | '2.39:1' | '4:3' | '9:16' | '1:1';

export type ShotSize =
  | 'ECU'
  | 'CU'
  | 'MCU'
  | 'MS'
  | 'MLS'
  | 'WS'
  | 'EWS'
  | 'OTS'
  | 'POV'
  | 'Insert';

export type CameraAngle =
  | 'Eye Level'
  | 'Low Angle'
  | 'High Angle'
  | 'Dutch Tilt'
  | 'Birds Eye'
  | 'Worms Eye';

export type CameraMovement =
  | 'Static'
  | 'Pan'
  | 'Tilt'
  | 'Dolly In'
  | 'Dolly Out'
  | 'Tracking'
  | 'Handheld'
  | 'Crane'
  | 'Zoom';

export type BoardStatus = 'active' | 'completed';

export type StrokeTool = 'pen' | 'pencil' | 'marker' | 'line' | 'rect' | 'arrow' | 'eraser';

export type GuideOverlay = 'none' | 'thirds' | 'golden' | 'safe' | 'crosshair';

export interface SketchStroke {
  id: string;
  tool: StrokeTool;
  color: string;
  width: number;
  opacity: number;
  /** Flat array of coordinates [x0, y0, x1, y1, ...] normalized to 800x450 logical canvas */
  points: number[];
}

export interface StoryboardFrame {
  id: string;
  boardId: string;
  order: number;
  title: string;
  shotSize: ShotSize;
  cameraAngle: CameraAngle;
  cameraMovement: CameraMovement;
  lens: string;
  durationSec: number;
  actionDescription: string;
  dialogue: string;
  audioNotes: string;
  backgroundColor: string;
  strokes: SketchStroke[];
  linkedScriptId?: string;
  linkedSceneId?: string;
  linkedSceneHeading?: string;
  authorId: string;
  lastEditedBy: string;
  lastEditedByName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface Collaborator {
  uid: string;
  boardId: string;
  displayName: string;
  role: 'owner' | 'editor';
  accentColor: string;
  joinedAtMs: number;
}

export interface Storyboard {
  id: string;
  title: string;
  description: string;
  director: string;
  aspectRatio: AspectRatio;
  ownerId: string;
  memberIds: string[];
  shareCode: string;
  lastJoinCode: string;
  frameCount: number;
  status: BoardStatus;
  linkedScriptId?: string;
  source: 'cloud' | 'local';
  hasPendingWrites?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PdfExportOptions {
  layout: '2x2' | '3x2' | '1x2';
  orientation: 'landscape' | 'portrait';
  paperSize: 'letter' | 'a4';
  includeCameraSpecs: boolean;
  includeDialogueAndAudio: boolean;
  includeTimecodes: boolean;
  includeGridOverlay: boolean;
  includeHeaderAndPages: boolean;
}

// Blueprint-synchronized volumetric limits & patterns (firebase-blueprint.json)
export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  INVITE_CODE_PATTERN: /^[A-Z0-9]{6,12}$/,
  HEX_COLOR_PATTERN: /^#[0-9A-Fa-f]{6}$/,
  TITLE_MAX: 120,
  DESCRIPTION_MAX: 600,
  DIRECTOR_MAX: 80,
  DISPLAY_NAME_MAX: 80,
  LENS_MAX: 24,
  ACTION_MAX: 1200,
  DIALOGUE_MAX: 800,
  AUDIO_MAX: 500,
  MAX_MEMBERS: 10,
  MAX_FRAMES: 200,
  MAX_STROKES: 120,
  MAX_POINTS_PER_STROKE: 240, // 120 (x, y) pairs
  MIN_DURATION_SEC: 0,
  MAX_DURATION_SEC: 36000,
  MAX_DURATION_MIN: 600,
} as const;

export const ASPECT_RATIOS: { value: AspectRatio; label: string; ratio: number }[] = [
  { value: '16:9', label: '16:9 Widescreen', ratio: 16 / 9 },
  { value: '2.39:1', label: '2.39:1 Anamorphic', ratio: 2.39 },
  { value: '4:3', label: '4:3 Classic Academy', ratio: 4 / 3 },
  { value: '9:16', label: '9:16 Vertical Mobile', ratio: 9 / 16 },
  { value: '1:1', label: '1:1 Square', ratio: 1 },
];

export const SHOT_SIZES: { value: ShotSize; label: string }[] = [
  { value: 'EWS', label: 'EWS · Extreme Wide' },
  { value: 'WS', label: 'WS · Wide Shot' },
  { value: 'MLS', label: 'MLS · Medium Long' },
  { value: 'MS', label: 'MS · Medium Shot' },
  { value: 'MCU', label: 'MCU · Medium Close-Up' },
  { value: 'CU', label: 'CU · Close-Up' },
  { value: 'ECU', label: 'ECU · Extreme Close-Up' },
  { value: 'OTS', label: 'OTS · Over the Shoulder' },
  { value: 'POV', label: 'POV · Point of View' },
  { value: 'Insert', label: 'Insert · Detail Cutaway' },
];

export const CAMERA_ANGLES: CameraAngle[] = [
  'Eye Level',
  'Low Angle',
  'High Angle',
  'Dutch Tilt',
  'Birds Eye',
  'Worms Eye',
];

export const CAMERA_MOVEMENTS: CameraMovement[] = [
  'Static',
  'Pan',
  'Tilt',
  'Dolly In',
  'Dolly Out',
  'Tracking',
  'Handheld',
  'Crane',
  'Zoom',
];

export const LENS_PRESETS = ['18mm', '24mm', '28mm', '35mm', '50mm', '85mm', '135mm', '200mm'];

export const COLLABORATOR_COLORS = [
  '#DC3B24',
  '#2563EB',
  '#0D9488',
  '#D97706',
  '#7C3AED',
  '#059669',
];

export function generateSafeId(prefix: string): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let rand = '';
  for (let i = 0; i < 10; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function generateShareCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export function clampString(val: string, max: number, fallback = ''): string {
  const trimmed = (val ?? '').slice(0, max);
  return trimmed.length > 0 ? trimmed : fallback;
}

export function sanitizeHexColor(color: string, fallback = '#FFFFFF'): string {
  if (typeof color === 'string' && BLUEPRINT_LIMITS.HEX_COLOR_PATTERN.test(color)) {
    return color;
  }
  return fallback;
}

export function sanitizeDuration(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.min(
    BLUEPRINT_LIMITS.MAX_DURATION_SEC,
    Math.max(BLUEPRINT_LIMITS.MIN_DURATION_SEC, Math.round(val * 100) / 100)
  );
}

export function secondsToMinutes(seconds: number): number {
  const safe = sanitizeDuration(seconds);
  return Math.round((safe / 60) * 100) / 100;
}

export function minutesToSeconds(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;
  return sanitizeDuration(minutes * 60);
}

export function formatDurationMinutes(seconds: number): string {
  const mins = secondsToMinutes(seconds);
  const text = Number.isInteger(mins)
    ? String(mins)
    : mins.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return `${text} min`;
}

/**
 * Ramer-Douglas-Peucker simplification for flat [x0,y0,x1,y1,...] point arrays.
 * Keeps vector strokes crisp while strictly bounding Firestore document size.
 */
export function simplifyFlatPoints(points: number[], epsilon = 1.8): number[] {
  const count = Math.floor(points.length / 2);
  if (count <= 2) return points.map((n) => Math.round(n * 10) / 10);

  const pts: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    pts.push([points[i * 2], points[i * 2 + 1]]);
  }

  function perpendicularDistance(
    pt: [number, number],
    lineStart: [number, number],
    lineEnd: [number, number]
  ): number {
    let dx = lineEnd[0] - lineStart[0];
    let dy = lineEnd[1] - lineStart[1];
    const mag = Math.hypot(dx, dy);
    if (mag > 0) {
      dx /= mag;
      dy /= mag;
    }
    const pvx = pt[0] - lineStart[0];
    const pvy = pt[1] - lineStart[1];
    const pvdot = dx * pvx + dy * pvy;
    const ax = pvx - pvdot * dx;
    const ay = pvy - pvdot * dy;
    return Math.hypot(ax, ay);
  }

  function rdp(arr: [number, number][], eps: number): [number, number][] {
    if (arr.length <= 2) return arr;
    let dmax = 0;
    let index = 0;
    const end = arr.length - 1;
    for (let i = 1; i < end; i++) {
      const d = perpendicularDistance(arr[i], arr[0], arr[end]);
      if (d > dmax) {
        index = i;
        dmax = d;
      }
    }
    if (dmax > eps) {
      const left = rdp(arr.slice(0, index + 1), eps);
      const right = rdp(arr.slice(index), eps);
      return left.slice(0, -1).concat(right);
    }
    return [arr[0], arr[end]];
  }

  let reduced = rdp(pts, epsilon);
  const maxPairs = BLUEPRINT_LIMITS.MAX_POINTS_PER_STROKE / 2;
  if (reduced.length > maxPairs) {
    const step = (reduced.length - 1) / (maxPairs - 1);
    const sampled: [number, number][] = [];
    for (let i = 0; i < maxPairs; i++) {
      sampled.push(reduced[Math.round(i * step)]);
    }
    reduced = sampled;
  }

  const out: number[] = [];
  for (const [x, y] of reduced) {
    out.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
  }
  return out;
}

export function sanitizeStrokes(strokes: SketchStroke[]): SketchStroke[] {
  return strokes.slice(-BLUEPRINT_LIMITS.MAX_STROKES).map((s) => ({
    id: clampString(s.id || generateSafeId('st'), 64, generateSafeId('st')),
    tool: s.tool,
    color: sanitizeHexColor(s.color, '#11161D'),
    width: Math.min(48, Math.max(1, Math.round(s.width * 10) / 10)),
    opacity: Math.min(1, Math.max(0.1, Math.round(s.opacity * 100) / 100)),
    points: simplifyFlatPoints(s.points, s.tool === 'line' || s.tool === 'rect' || s.tool === 'arrow' ? 0 : 1.6),
  }));
}

export function formatRuntime(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) {
    return `${secs.toFixed(1)}s`;
  }
  const secStr = secs < 10 ? `0${secs.toFixed(1)}` : secs.toFixed(1);
  return `${mins}m ${secStr}s`;
}

export function formatTimecode(seconds: number): string {
  const total = Math.max(0, seconds);
  const mins = Math.floor(total / 60);
  const secs = Math.floor(total % 60);
  const frames = Math.round((total - Math.floor(total)) * 24);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `00:${pad(mins)}:${pad(secs)}:${pad(Math.min(23, frames))}`;
}
