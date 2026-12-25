import {
  generateSafeId,
  type Storyboard,
  type StoryboardFrame,
} from '../types/storyboard';
import type { Screenplay } from '../types/screenplay';

const LOCAL_STORAGE_KEY = 'slateframe_offline_studio_v1';
const LEGACY_DEMO_BOARD_ID = 'local_midnight_transit';

export interface LocalStudioData {
  boards: Storyboard[];
  framesByBoard: Record<string, StoryboardFrame[]>;
  scripts: Screenplay[];
}

function createEmptyStudioData(): LocalStudioData {
  return {
    boards: [],
    framesByBoard: {},
    scripts: [],
  };
}

function stripUntouchedLegacyDemo(data: LocalStudioData): LocalStudioData {
  const hasOnlyLegacyDemo =
    data.boards.length === 1 &&
    data.scripts.length === 0 &&
    data.boards[0].id === LEGACY_DEMO_BOARD_ID &&
    data.boards[0].director === 'Studio Draft';

  if (hasOnlyLegacyDemo) {
    const cleaned = createEmptyStudioData();
    saveLocalStudioData(cleaned);
    return cleaned;
  }
  return data;
}

export function loadLocalStudioData(): LocalStudioData {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      return createEmptyStudioData();
    }
    const parsed = JSON.parse(raw) as Partial<LocalStudioData>;
    if (!parsed || !Array.isArray(parsed.boards) || typeof parsed.framesByBoard !== 'object') {
      return createEmptyStudioData();
    }
    const normalized: LocalStudioData = {
      boards: parsed.boards,
      framesByBoard: parsed.framesByBoard ?? {},
      scripts: Array.isArray(parsed.scripts) ? parsed.scripts : [],
    };
    return stripUntouchedLegacyDemo(normalized);
  } catch {
    return createEmptyStudioData();
  }
}

export function saveLocalStudioData(data: LocalStudioData): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.error('Failed to persist offline studio data:', err);
  }
}

export function createBlankFrame(
  boardId: string,
  order: number,
  authorId: string,
  authorName: string
): StoryboardFrame {
  const now = Date.now();
  return {
    id: generateSafeId('frame'),
    boardId,
    order,
    title: `Shot ${String(order + 1).padStart(2, '0')}`,
    shotSize: 'MS',
    cameraAngle: 'Eye Level',
    cameraMovement: 'Static',
    lens: '35mm',
    durationSec: 3.0,
    actionDescription: '',
    dialogue: '',
    audioNotes: '',
    backgroundColor: '#FFFFFF',
    strokes: [],
    authorId,
    lastEditedBy: authorId,
    lastEditedByName: authorName,
    createdAtMs: now,
    updatedAtMs: now,
  };
}
