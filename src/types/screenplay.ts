import { generateSafeId } from './storyboard';

export type ScreenplayElementType =
  | 'scene_heading'
  | 'action'
  | 'character'
  | 'parenthetical'
  | 'dialogue'
  | 'transition'
  | 'shot';

export interface ScreenplayElement {
  id: string;
  type: ScreenplayElementType;
  text: string;
  synopsis?: string;
  note?: string;
  durationMin?: number;
}

export interface Screenplay {
  id: string;
  title: string;
  author: string;
  logline: string;
  draftLabel: string;
  contact: string;
  linkedBoardId: string;
  ownerId: string;
  memberIds: string[];
  elements: ScreenplayElement[];
  sceneCount: number;
  pageCount: number;
  status: 'active' | 'completed';
  source: 'cloud' | 'local';
  hasPendingWrites?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ScreenplaySceneSummary {
  id: string;
  sceneNumber: number;
  heading: string;
  previewText: string;
  synopsis: string;
  note: string;
  durationMin?: number;
  pageNumber: number;
  elementIndex: number;
}

export interface ScreenplayPdfOptions {
  paperSize: 'letter' | 'a4';
  includeTitlePage: boolean;
  includeSceneNumbers: boolean;
  includeSceneDurations: boolean;
  includePageNumbers: boolean;
  includeLinkedShotTags: boolean;
  autoContd?: boolean;
  pageBreakContd?: boolean;
  boldSceneHeadings?: boolean;
}

/**
 * Per Screenplay.com Basic Screenplay Format, FADE IN: sits flush-left at the
 * opening of the script, whereas other transitions (CUT TO:, DISSOLVE TO:, FADE OUT.)
 * sit flush against the right margin.
 */
export function isLeftAlignedTransition(text: string): boolean {
  return /^FADE\s+IN\b/i.test(text.trim());
}

export const SCREENPLAY_LIMITS = {
  TITLE_MAX: 120,
  AUTHOR_MAX: 80,
  LOGLINE_MAX: 600,
  DRAFT_LABEL_MAX: 40,
  CONTACT_MAX: 200,
  MAX_ELEMENTS: 4000,
  ELEMENT_TEXT_MAX: 4000,
  SYNOPSIS_MAX: 400,
  NOTE_MAX: 1000,
  MAX_SCENE_DURATION_MIN: 600,
} as const;

export function sanitizeSceneDurationMin(val: unknown): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) {
    return undefined;
  }
  const clamped = Math.min(
    SCREENPLAY_LIMITS.MAX_SCENE_DURATION_MIN,
    Math.round(val * 100) / 100
  );
  return clamped > 0 ? clamped : undefined;
}

export function formatMinutes(minutes: number): string {
  const safe = Math.max(0, Number.isFinite(minutes) ? minutes : 0);
  const rounded = Math.round(safe * 100) / 100;
  const text = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return `${text} min`;
}

export const SCREENPLAY_ELEMENT_META: {
  type: ScreenplayElementType;
  label: string;
  shortLabel: string;
  placeholder: string;
}[] = [
  {
    type: 'scene_heading',
    label: 'Scene Heading',
    shortLabel: 'Scene',
    placeholder: 'INT. LOCATION - DAY',
  },
  {
    type: 'action',
    label: 'Action',
    shortLabel: 'Action',
    placeholder: 'Describe what we see and hear on screen...',
  },
  {
    type: 'character',
    label: 'Character',
    shortLabel: 'Character',
    placeholder: 'CHARACTER NAME',
  },
  {
    type: 'parenthetical',
    label: 'Parenthetical',
    shortLabel: '(Paren)',
    placeholder: '(beat, whispering)',
  },
  {
    type: 'dialogue',
    label: 'Dialogue',
    shortLabel: 'Dialogue',
    placeholder: 'Spoken dialogue line...',
  },
  {
    type: 'transition',
    label: 'Transition',
    shortLabel: 'Transition',
    placeholder: 'CUT TO:',
  },
  {
    type: 'shot',
    label: 'Shot',
    shortLabel: 'Shot',
    placeholder: 'CLOSE ON THE LETTER',
  },
];

export const VALID_ELEMENT_TYPES: readonly ScreenplayElementType[] = [
  'scene_heading',
  'action',
  'character',
  'parenthetical',
  'dialogue',
  'transition',
  'shot',
];

export function createScreenplayElement(
  type: ScreenplayElementType,
  text = ''
): ScreenplayElement {
  return {
    id: generateSafeId('el'),
    type,
    text,
  };
}

export function sanitizeScreenplayElements(elements: ScreenplayElement[]): ScreenplayElement[] {
  return elements.slice(0, SCREENPLAY_LIMITS.MAX_ELEMENTS).map((el) => {
    const cleaned: ScreenplayElement = {
      id:
        typeof el.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(el.id)
          ? el.id
          : generateSafeId('el'),
      type: VALID_ELEMENT_TYPES.includes(el.type) ? el.type : 'action',
      text: typeof el.text === 'string' ? el.text.slice(0, SCREENPLAY_LIMITS.ELEMENT_TEXT_MAX) : '',
    };
    if (typeof el.synopsis === 'string' && el.synopsis.trim()) {
      cleaned.synopsis = el.synopsis.slice(0, SCREENPLAY_LIMITS.SYNOPSIS_MAX);
    }
    if (typeof el.note === 'string' && el.note.trim()) {
      cleaned.note = el.note.slice(0, SCREENPLAY_LIMITS.NOTE_MAX);
    }
    const cleanDuration = sanitizeSceneDurationMin(el.durationMin);
    if (cleaned.type === 'scene_heading' && cleanDuration !== undefined) {
      cleaned.durationMin = cleanDuration;
    }
    return cleaned;
  });
}

function estimateElementLines(
  el: ScreenplayElement,
  prevType: ScreenplayElementType | null = null
): number {
  const charsPerLine =
    el.type === 'dialogue'
      ? 35
      : el.type === 'parenthetical'
      ? 24
      : el.type === 'character'
      ? 38
      : 60;
  const manualLines = el.text.split('\n');
  const rawLines = manualLines.reduce(
    (sum, line) => sum + Math.max(1, Math.ceil((line.trim().length || 1) / charsPerLine)),
    0
  );
  let spacingBefore = 0;
  if (prevType !== null) {
    if (el.type === 'scene_heading') {
      spacingBefore = 2;
    } else if (el.type === 'parenthetical') {
      spacingBefore = prevType === 'character' || prevType === 'dialogue' ? 0 : 1;
    } else if (el.type === 'dialogue') {
      spacingBefore = prevType === 'character' || prevType === 'parenthetical' ? 0 : 1;
    } else {
      spacingBefore = 1;
    }
  }
  return rawLines + spacingBefore;
}

export function extractScreenplayScenes(elements: ScreenplayElement[]): ScreenplaySceneSummary[] {
  const scenes: ScreenplaySceneSummary[] = [];
  let sceneNumber = 0;
  let runningLines = 0;

  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    const prevType = i > 0 ? elements[i - 1].type : null;
    const pageNumber = Math.max(1, Math.floor(runningLines / 54) + 1);
    if (el.type === 'scene_heading') {
      sceneNumber += 1;
      const snippetParts: string[] = [];
      for (let j = i + 1; j < elements.length && snippetParts.length < 2; j++) {
        const nextEl = elements[j];
        if (nextEl.type === 'scene_heading') break;
        const cleaned = nextEl.text.trim();
        if (cleaned) snippetParts.push(cleaned);
      }

      scenes.push({
        id: el.id,
        sceneNumber,
        heading: el.text.trim().toUpperCase() || `SCENE ${sceneNumber}`,
        previewText: snippetParts.join(' '),
        synopsis: (el.synopsis || '').trim(),
        note: (el.note || '').trim(),
        durationMin: sanitizeSceneDurationMin(el.durationMin),
        pageNumber,
        elementIndex: i,
      });
    }
    runningLines += estimateElementLines(el, prevType);
  }

  return scenes;
}

export interface ScreenplaySceneGroup {
  id: string;
  sceneNumber: number | null;
  pageNumber: number;
  startIndex: number;
  endIndex: number;
  headingElement: ScreenplayElement | null;
  items: { element: ScreenplayElement; index: number }[];
}

export function groupElementsIntoScenes(elements: ScreenplayElement[]): ScreenplaySceneGroup[] {
  const groups: ScreenplaySceneGroup[] = [];
  let sceneNumber = 0;
  let runningLines = 0;

  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    const pageNumber = Math.max(1, Math.floor(runningLines / 54) + 1);
    if (el.type === 'scene_heading') {
      sceneNumber += 1;
      groups.push({
        id: el.id,
        sceneNumber,
        pageNumber,
        startIndex: i,
        endIndex: i + 1,
        headingElement: el,
        items: [{ element: el, index: i }],
      });
    } else if (groups.length === 0) {
      groups.push({
        id: el.id,
        sceneNumber: null,
        pageNumber,
        startIndex: i,
        endIndex: i + 1,
        headingElement: null,
        items: [{ element: el, index: i }],
      });
    } else {
      const current = groups[groups.length - 1];
      current.items.push({ element: el, index: i });
      current.endIndex = i + 1;
    }
    runningLines += estimateElementLines(el, i > 0 ? elements[i - 1].type : null);
  }

  return groups;
}

export function getSceneContentForShot(
  elements: ScreenplayElement[],
  sceneId: string
): { heading: string; action: string; dialogue: string } | null {
  const startIdx = elements.findIndex((el) => el.id === sceneId && el.type === 'scene_heading');
  if (startIdx < 0) return null;

  const heading = elements[startIdx].text.trim().toUpperCase() || 'UNTITLED SCENE';
  const actionLines: string[] = [];
  const dialogueLines: string[] = [];
  let currentSpeaker = '';

  for (let i = startIdx + 1; i < elements.length; i++) {
    const el = elements[i];
    if (el.type === 'scene_heading') break;
    const text = el.text.trim();
    if (!text) continue;

    if (el.type === 'action' || el.type === 'shot') {
      actionLines.push(text);
    } else if (el.type === 'character') {
      currentSpeaker = text.toUpperCase();
    } else if (el.type === 'dialogue') {
      dialogueLines.push(currentSpeaker ? `${currentSpeaker}: ${text}` : text);
    }
  }

  return {
    heading,
    action: actionLines.join('\n').slice(0, 1200),
    dialogue: dialogueLines.join('\n').slice(0, 800),
  };
}

/**
 * Normalizes a character cue by stripping trailing extensions like (V.O.), (O.S.), (CONT'D).
 */
export function normalizeCharacterName(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface CharacterReportItem {
  name: string;
  dialogueBlocks: number;
  wordCount: number;
  sceneIds: string[];
  firstElementId: string;
}

export interface LocationReportItem {
  location: string;
  sceneCount: number;
  sceneIds: string[];
}

export interface ScreenplayStats {
  pageCount: number;
  estimatedMinutes: number;
  plannedSceneMinutes: number;
  timedSceneCount: number;
  wordCount: number;
  dialogueWords: number;
  actionWords: number;
  sceneCount: number;
  intCount: number;
  extCount: number;
  intExtCount: number;
  dayCount: number;
  nightCount: number;
  characters: CharacterReportItem[];
  locations: LocationReportItem[];
}

export function extractBaseLocation(heading: string): string {
  const cleaned = heading
    .trim()
    .toUpperCase()
    .replace(/^(INT\.\/EXT\.|EXT\.\/INT\.|I\/E\.|INT\.|EXT\.)\s*/i, '')
    .replace(/\s*[-–—]\s*(DAY|NIGHT|DAWN|DUSK|CONTINUOUS|LATER|SAME|MORNING|EVENING|AFTERNOON|MOMENTS LATER).*$/i, '')
    .trim();
  return cleaned;
}

export function computeScreenplayStats(elements: ScreenplayElement[]): ScreenplayStats {
  let wordCount = 0;
  let dialogueWords = 0;
  let actionWords = 0;
  let sceneCount = 0;
  let plannedSceneMinutes = 0;
  let timedSceneCount = 0;
  let intCount = 0;
  let extCount = 0;
  let intExtCount = 0;
  let dayCount = 0;
  let nightCount = 0;

  let currentSceneId = '';
  let currentSpeaker = '';

  const charMap = new Map<string, CharacterReportItem>();
  const locMap = new Map<string, LocationReportItem>();

  for (const el of elements) {
    const trimmed = el.text.trim();
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
    wordCount += words;

    if (el.type === 'scene_heading') {
      sceneCount += 1;
      const sceneDur = sanitizeSceneDurationMin(el.durationMin);
      if (sceneDur !== undefined) {
        plannedSceneMinutes += sceneDur;
        timedSceneCount += 1;
      }
      currentSceneId = el.id;
      currentSpeaker = '';
      const upper = trimmed.toUpperCase();
      if (/^(INT\.\/EXT\.|EXT\.\/INT\.|I\/E\.)/.test(upper)) {
        intExtCount += 1;
      } else if (/^EXT\./.test(upper)) {
        extCount += 1;
      } else if (/^INT\./.test(upper)) {
        intCount += 1;
      }
      if (/\bNIGHT\b|\bDUSK\b|\bEVENING\b/.test(upper)) {
        nightCount += 1;
      } else if (/\bDAY\b|\bDAWN\b|\bMORNING\b|\bAFTERNOON\b/.test(upper)) {
        dayCount += 1;
      }

      const loc = extractBaseLocation(upper);
      if (loc) {
        const existing = locMap.get(loc);
        if (existing) {
          existing.sceneCount += 1;
          existing.sceneIds.push(el.id);
        } else {
          locMap.set(loc, { location: loc, sceneCount: 1, sceneIds: [el.id] });
        }
      }
    } else if (el.type === 'character') {
      const name = normalizeCharacterName(trimmed);
      currentSpeaker = name;
      if (name) {
        const existing = charMap.get(name);
        if (existing) {
          existing.dialogueBlocks += 1;
          if (currentSceneId && !existing.sceneIds.includes(currentSceneId)) {
            existing.sceneIds.push(currentSceneId);
          }
        } else {
          charMap.set(name, {
            name,
            dialogueBlocks: 1,
            wordCount: 0,
            sceneIds: currentSceneId ? [currentSceneId] : [],
            firstElementId: el.id,
          });
        }
      }
    } else if (el.type === 'dialogue') {
      dialogueWords += words;
      if (currentSpeaker) {
        const existing = charMap.get(currentSpeaker);
        if (existing) existing.wordCount += words;
      }
    } else if (el.type === 'action' || el.type === 'shot') {
      actionWords += words;
      currentSpeaker = '';
    }
  }

  const pageCount = estimateScreenplayPages(elements);
  const characters = Array.from(charMap.values()).sort(
    (a, b) => b.dialogueBlocks - a.dialogueBlocks || b.wordCount - a.wordCount
  );
  const locations = Array.from(locMap.values()).sort((a, b) => b.sceneCount - a.sceneCount);

  return {
    pageCount,
    estimatedMinutes: pageCount,
    plannedSceneMinutes: Math.round(plannedSceneMinutes * 100) / 100,
    timedSceneCount,
    wordCount,
    dialogueWords,
    actionWords,
    sceneCount,
    intCount,
    extCount,
    intExtCount,
    dayCount,
    nightCount,
    characters,
    locations,
  };
}

/**
 * Estimates standard screenplay page count (~54 lines per page in 12pt Courier).
 */
export function estimateScreenplayPages(elements: ScreenplayElement[]): number {
  if (elements.length === 0) return 1;
  let totalLines = 0;
  for (let i = 0; i < elements.length; i++) {
    totalLines += estimateElementLines(elements[i], i > 0 ? elements[i - 1].type : null);
  }
  return Math.max(1, Math.min(400, Math.ceil(totalLines / 54)));
}

export function getNextElementTypeOnEnter(current: ScreenplayElementType): ScreenplayElementType {
  switch (current) {
    case 'scene_heading':
      return 'action';
    case 'character':
      return 'dialogue';
    case 'parenthetical':
      return 'dialogue';
    case 'dialogue':
      return 'action';
    case 'transition':
      return 'scene_heading';
    case 'shot':
      return 'action';
    case 'action':
    default:
      return 'action';
  }
}

export function cycleElementTypeOnTab(current: ScreenplayElementType): ScreenplayElementType {
  const order: ScreenplayElementType[] = [
    'action',
    'character',
    'parenthetical',
    'dialogue',
    'transition',
    'scene_heading',
    'shot',
  ];
  const idx = order.indexOf(current);
  return order[(idx + 1) % order.length];
}
