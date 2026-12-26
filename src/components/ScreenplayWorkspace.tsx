import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignLeft,
  ArrowDown,
  ArrowLeft,
  ArrowRightToLine,
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Clapperboard,
  Clock,
  ExternalLink,
  FileDown,
  FileText,
  Film,
  GripVertical,
  LayoutGrid,
  Link2,
  MessageSquare,
  PanelLeft,
  Parentheses,
  Plus,
  Redo2,
  Replace,
  Search,
  Settings,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  Undo2,
  Unlink,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  computeScreenplayStats,
  createScreenplayElement,
  cycleElementTypeOnTab,
  extractBaseLocation,
  extractScreenplayScenes,
  formatMinutes,
  getNextElementTypeOnEnter,
  groupElementsIntoScenes,
  isLeftAlignedTransition,
  normalizeCharacterName,
  sanitizeSceneDurationMin,
  SCREENPLAY_ELEMENT_META,
  SCREENPLAY_LIMITS,
  type Screenplay,
  type ScreenplayElement,
  type ScreenplayElementType,
  type ScreenplaySceneGroup,
} from '../types/screenplay';
import type { Storyboard, StoryboardFrame } from '../types/storyboard';
import { useVisualViewportLock } from '../hooks/useVisualViewport';
import { FrameThumbnail } from './FrameThumbnail';
import { ScreenplayBeatBoard } from './ScreenplayBeatBoard';
import { ScreenplayNavigator } from './ScreenplayNavigator';

interface ScreenplayWorkspaceProps {
  script: Screenplay;
  boards: Storyboard[];
  framesByBoard: Record<string, StoryboardFrame[]>;
  focusSceneId?: string | null;
  onClearFocusScene?: () => void;
  onBackToLibrary: () => void;
  onOpenSettings: () => void;
  onOpenExport: () => void;
  onUpdateScript: (
    patch: Partial<
      Pick<
        Screenplay,
        'title' | 'author' | 'logline' | 'draftLabel' | 'contact' | 'linkedBoardId' | 'elements'
      >
    >
  ) => void;
  onOpenBoardFrame: (boardId: string, frameId?: string) => void;
  onCreateShotFromScene: (
    script: Screenplay,
    sceneId: string,
    targetBoardId?: string
  ) => Promise<void>;
  onLinkFrameToScene: (
    boardId: string,
    frameId: string,
    link: { scriptId: string; sceneId: string; sceneHeading: string } | null
  ) => Promise<void>;
}

const SLUGLINE_PREFIXES = ['INT. ', 'EXT. ', 'INT./EXT. ', 'EXT./INT. '];
const SLUGLINE_TIMES = [' - DAY', ' - NIGHT', ' - CONTINUOUS', ' - LATER'];
const CHARACTER_EXTENSIONS = [' (V.O.)', ' (O.S.)', " (CONT'D)"];
const TRANSITION_PRESETS = ['FADE IN:', 'CUT TO:', 'DISSOLVE TO:', 'SMASH CUT TO:', 'FADE OUT.'];
const SHORTCUT_ELEMENT_ORDER: ScreenplayElementType[] = [
  'scene_heading',
  'action',
  'character',
  'parenthetical',
  'dialogue',
  'transition',
  'shot',
];

const ELEMENT_ICONS: Record<
  ScreenplayElementType,
  React.ComponentType<{ className?: string }>
> = {
  scene_heading: Film,
  action: AlignLeft,
  character: UserIcon,
  parenthetical: Parentheses,
  dialogue: MessageSquare,
  transition: ArrowRightToLine,
  shot: Camera,
};

const ELEMENT_PREVIEW_HINT: Record<ScreenplayElementType, string> = {
  scene_heading: 'INT. LOCATION - DAY',
  action: 'Visual action & description',
  character: 'CHARACTER NAME',
  parenthetical: '(beat, quietly)',
  dialogue: 'Spoken lines',
  transition: 'CUT TO:',
  shot: 'CLOSE ON',
};

function getElementLayoutClasses(type: ScreenplayElementType, text = ''): string {
  switch (type) {
    case 'scene_heading':
      return 'pl-0 pr-0 uppercase tracking-[0.01em] text-[var(--md-on-surface)]';
    case 'action':
      return 'pl-0 pr-0 text-[var(--md-on-surface)]';
    case 'character':
      return 'pl-[24%] sm:pl-[36.67%] pr-0 uppercase text-[var(--md-on-surface)]';
    case 'parenthetical':
      return 'pl-[18%] sm:pl-[26.67%] pr-[12%] sm:pr-[33.33%] text-[var(--md-on-surface)]';
    case 'dialogue':
      return 'pl-[10%] sm:pl-[16.67%] pr-[8%] sm:pr-[25%] text-[var(--md-on-surface)]';
    case 'transition':
      return isLeftAlignedTransition(text)
        ? 'pl-0 pr-0 text-left uppercase text-[var(--md-on-surface)]'
        : 'pl-[30%] pr-0 text-right uppercase text-[var(--md-on-surface)]';
    case 'shot':
      return 'pl-0 pr-0 uppercase text-[var(--md-on-surface)]';
    default:
      return 'pl-0 pr-0';
  }
}

function getElementTopSpacing(
  type: ScreenplayElementType,
  prevType: ScreenplayElementType | null
): string {
  if (!prevType) return 'mt-0';
  if (type === 'scene_heading') return 'mt-0';
  if (type === 'parenthetical') {
    return prevType === 'character' || prevType === 'dialogue' ? 'mt-0' : 'mt-4';
  }
  if (type === 'dialogue') {
    return prevType === 'character' || prevType === 'parenthetical' ? 'mt-0' : 'mt-4';
  }
  return 'mt-4';
}

const MAX_UNDO_HISTORY = 100;
const TYPING_COALESCE_MS = 700;

function cloneElements(list: ScreenplayElement[]): ScreenplayElement[] {
  return list.map((el) => ({ ...el }));
}

export const ScreenplayWorkspace: React.FC<ScreenplayWorkspaceProps> = ({
  script,
  boards,
  framesByBoard,
  focusSceneId,
  onClearFocusScene,
  onBackToLibrary,
  onOpenSettings,
  onOpenExport,
  onUpdateScript,
  onOpenBoardFrame,
  onCreateShotFromScene,
  onLinkFrameToScene,
}) => {
  const viewportStyle = useVisualViewportLock();
  const [activeElementId, setActiveElementId] = useState<string | null>(
    script.elements[0]?.id ?? null
  );
  const [showMetaDrawer, setShowMetaDrawer] = useState(false);
  const [showNavigator, setShowNavigator] = useState(false);
  const [viewMode, setViewMode] = useState<'script' | 'cards'>('script');
  const [openMenu, setOpenMenu] = useState<'style' | 'insert' | null>(null);
  const [creatingForSceneId, setCreatingForSceneId] = useState<string | null>(null);
  const [highlightedSceneId, setHighlightedSceneId] = useState<string | null>(null);
  const [linkingSceneId, setLinkingSceneId] = useState<string | null>(null);
  const [openNoteSceneIds, setOpenNoteSceneIds] = useState<Record<string, boolean>>({});
  const [showSceneDurations, setShowSceneDurations] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('scriptio_show_scene_durations');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('scriptio_show_scene_durations', String(showSceneDurations));
    } catch {
      // Ignore storage errors
    }
  }, [showSceneDurations]);

  // Find & Replace state
  const [showFindBar, setShowFindBar] = useState(false);
  const [showReplaceRow, setShowReplaceRow] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const findInputRef = useRef<HTMLInputElement | null>(null);

  // Undo / Redo history stacks
  const [undoStack, setUndoStack] = useState<ScreenplayElement[][]>([]);
  const [redoStack, setRedoStack] = useState<ScreenplayElement[][]>([]);
  const undoStackRef = useRef<ScreenplayElement[][]>(undoStack);
  undoStackRef.current = undoStack;
  const redoStackRef = useRef<ScreenplayElement[][]>(redoStack);
  redoStackRef.current = redoStack;
  const lastTypingSnapshotRef = useRef<{ elementId: string; timestamp: number } | null>(null);
  const elementsRef = useRef<ScreenplayElement[]>(script.elements);
  elementsRef.current = script.elements;

  // Scene container drag-and-drop & minimize/maximize state
  const [dragGroupIdx, setDragGroupIdx] = useState<number | null>(null);
  const [dropGroupIdx, setDropGroupIdx] = useState<number | null>(null);
  const [collapsedSceneIds, setCollapsedSceneIds] = useState<Record<string, boolean>>({});

  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const sceneBlockRefs = useRef<Record<string, HTMLElement | null>>({});

  // Reset history & collapse state when switching to another screenplay
  useEffect(() => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    setUndoStack([]);
    setRedoStack([]);
    setCollapsedSceneIds({});
    setOpenNoteSceneIds({});
    setShowFindBar(false);
    setFindQuery('');
    setReplaceQuery('');
    lastTypingSnapshotRef.current = null;
    setActiveElementId(script.elements[0]?.id ?? null);
  }, [script.id]);

  const elements = script.elements;
  const activeIndex = elements.findIndex((el) => el.id === activeElementId);
  const activeElement = activeIndex >= 0 ? elements[activeIndex] : null;
  const activeMeta =
    SCREENPLAY_ELEMENT_META.find((m) => m.type === (activeElement?.type || 'action')) ||
    SCREENPLAY_ELEMENT_META[1];
  const ActiveIcon = ELEMENT_ICONS[activeMeta.type];
  const linkedBoard = boards.find((b) => b.id === script.linkedBoardId) || null;

  const scenes = useMemo(() => extractScreenplayScenes(elements), [elements]);
  const stats = useMemo(() => computeScreenplayStats(elements), [elements]);
  const sceneGroups = useMemo(() => groupElementsIntoScenes(elements), [elements]);
  const activeGroupIndex = useMemo(
    () =>
      sceneGroups.findIndex((g) => g.items.some((item) => item.element.id === activeElementId)),
    [sceneGroups, activeElementId]
  );
  const activeSceneId =
    activeGroupIndex >= 0 ? sceneGroups[activeGroupIndex]?.headingElement?.id ?? null : null;
  const allScenesCollapsed =
    sceneGroups.length > 0 && sceneGroups.every((g) => Boolean(collapsedSceneIds[g.id]));

  // Smart Type autocomplete pools (characters + locations already in this script)
  const knownCharacters = useMemo(() => stats.characters.map((c) => c.name), [stats.characters]);
  const knownLocations = useMemo(() => stats.locations.map((l) => l.location), [stats.locations]);

  // Compute Find & Replace matches across all screenplay elements
  const findMatches = useMemo(() => {
    if (!showFindBar || !findQuery) return [] as { elementId: string; start: number; end: number }[];
    const needle = matchCase ? findQuery : findQuery.toLowerCase();
    const list: { elementId: string; start: number; end: number }[] = [];
    for (const el of elements) {
      const haystack = matchCase ? el.text : el.text.toLowerCase();
      let from = 0;
      while (from < haystack.length) {
        const idx = haystack.indexOf(needle, from);
        if (idx < 0) break;
        list.push({ elementId: el.id, start: idx, end: idx + findQuery.length });
        from = idx + Math.max(1, findQuery.length);
      }
    }
    return list;
  }, [showFindBar, findQuery, matchCase, elements]);

  useEffect(() => {
    if (findMatches.length === 0) {
      setActiveMatchIdx(0);
    } else if (activeMatchIdx >= findMatches.length) {
      setActiveMatchIdx(0);
    }
  }, [findMatches.length, activeMatchIdx]);

  const toggleSceneCollapsed = useCallback((groupId: string) => {
    setCollapsedSceneIds((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  }, []);

  const expandScene = useCallback((groupId: string) => {
    setCollapsedSceneIds((prev) => (prev[groupId] ? { ...prev, [groupId]: false } : prev));
  }, []);

  const toggleSceneNote = useCallback((groupId: string) => {
    setOpenNoteSceneIds((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  }, []);

  const handleToggleCollapseAll = useCallback(() => {
    if (allScenesCollapsed) {
      setCollapsedSceneIds({});
    } else {
      const next: Record<string, boolean> = {};
      sceneGroups.forEach((g) => {
        next[g.id] = true;
      });
      setCollapsedSceneIds(next);
    }
  }, [allScenesCollapsed, sceneGroups]);

  // Close Google Docs-style toolbar dropdowns on outside click or Escape
  useEffect(() => {
    if (!openMenu) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openMenu]);

  // Collect all frames across all boards linked to this script's scenes
  const linkedShotsByScene = useMemo(() => {
    const map: Record<string, { board: Storyboard; frame: StoryboardFrame }[]> = {};
    for (const board of boards) {
      const boardFrames = framesByBoard[board.id] || [];
      for (const frame of boardFrames) {
        if (frame.linkedScriptId === script.id && frame.linkedSceneId) {
          if (!map[frame.linkedSceneId]) map[frame.linkedSceneId] = [];
          map[frame.linkedSceneId].push({ board, frame });
        }
      }
    }
    return map;
  }, [boards, framesByBoard, script.id]);

  const linkedShotCountByScene = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const [sceneId, list] of Object.entries(linkedShotsByScene)) {
      counts[sceneId] = list.length;
    }
    return counts;
  }, [linkedShotsByScene]);

  // Available frames in the linked board (or first board if none linked) for quick linking
  const candidateBoard = linkedBoard || boards[0] || null;
  const candidateBoardFrames = candidateBoard ? framesByBoard[candidateBoard.id] || [] : [];

  // Auto-resize all textareas when elements change, collapsed scenes expand, or switching back to script view
  useEffect(() => {
    Object.values(textareaRefs.current).forEach((ta) => {
      if (!ta) return;
      ta.style.height = 'auto';
      ta.style.height = `${ta.scrollHeight}px`;
    });
  }, [elements, collapsedSceneIds, viewMode]);

  // Jump & highlight a specific scene when coming from a Storyboard shot
  useEffect(() => {
    if (!focusSceneId) return;
    expandScene(focusSceneId);
    const node = sceneBlockRefs.current[focusSceneId];
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setActiveElementId(focusSceneId);
      setHighlightedSceneId(focusSceneId);
      const timer = window.setTimeout(() => {
        setHighlightedSceneId(null);
        onClearFocusScene?.();
      }, 2400);
      return () => window.clearTimeout(timer);
    }
  }, [focusSceneId, onClearFocusScene, expandScene]);

  const focusElement = useCallback((id: string, caretEnd = true) => {
    setActiveElementId(id);
    requestAnimationFrame(() => {
      const ta = textareaRefs.current[id];
      if (!ta) return;
      ta.focus();
      if (caretEnd) {
        const len = ta.value.length;
        ta.setSelectionRange(len, len);
      }
    });
  }, []);

  const pushUndoSnapshot = useCallback(
    (mode: 'structural' | 'typing', elementId?: string) => {
      const now = Date.now();
      if (mode === 'typing' && elementId) {
        const last = lastTypingSnapshotRef.current;
        if (last && last.elementId === elementId && now - last.timestamp < TYPING_COALESCE_MS) {
          lastTypingSnapshotRef.current = { elementId, timestamp: now };
          if (redoStackRef.current.length > 0) {
            redoStackRef.current = [];
            setRedoStack([]);
          }
          return;
        }
        lastTypingSnapshotRef.current = { elementId, timestamp: now };
      } else {
        lastTypingSnapshotRef.current = null;
      }

      const snapshot = cloneElements(elementsRef.current);
      const nextUndo = [...undoStackRef.current.slice(-(MAX_UNDO_HISTORY - 1)), snapshot];
      undoStackRef.current = nextUndo;
      redoStackRef.current = [];
      setUndoStack(nextUndo);
      setRedoStack([]);
    },
    []
  );

  const commitElements = useCallback(
    (nextElements: ScreenplayElement[]) => {
      onUpdateScript({ elements: nextElements });
    },
    [onUpdateScript]
  );

  const handleUndo = useCallback(() => {
    const prevUndo = undoStackRef.current;
    if (prevUndo.length === 0) return;
    const previous = prevUndo[prevUndo.length - 1];
    const currentSnapshot = cloneElements(elementsRef.current);
    const nextUndo = prevUndo.slice(0, -1);
    const nextRedo = [...redoStackRef.current.slice(-(MAX_UNDO_HISTORY - 1)), currentSnapshot];
    lastTypingSnapshotRef.current = null;
    undoStackRef.current = nextUndo;
    redoStackRef.current = nextRedo;
    setUndoStack(nextUndo);
    setRedoStack(nextRedo);
    commitElements(cloneElements(previous));
    setActiveElementId((curr) =>
      curr && previous.some((el) => el.id === curr) ? curr : previous[0]?.id ?? null
    );
  }, [commitElements]);

  const handleRedo = useCallback(() => {
    const prevRedo = redoStackRef.current;
    if (prevRedo.length === 0) return;
    const next = prevRedo[prevRedo.length - 1];
    const currentSnapshot = cloneElements(elementsRef.current);
    const nextRedo = prevRedo.slice(0, -1);
    const nextUndo = [...undoStackRef.current.slice(-(MAX_UNDO_HISTORY - 1)), currentSnapshot];
    lastTypingSnapshotRef.current = null;
    undoStackRef.current = nextUndo;
    redoStackRef.current = nextRedo;
    setRedoStack(nextRedo);
    setUndoStack(nextUndo);
    commitElements(cloneElements(next));
    setActiveElementId((curr) =>
      curr && next.some((el) => el.id === curr) ? curr : next[0]?.id ?? null
    );
  }, [commitElements]);

  // Global keyboard shortcuts: Undo/Redo, Find (Ctrl/Cmd+F), and Format (Ctrl/Cmd+1..7)
  useEffect(() => {
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();

      if (key === 'f') {
        e.preventDefault();
        setViewMode('script');
        setShowFindBar(true);
        requestAnimationFrame(() => findInputRef.current?.focus());
        return;
      }

      const target = e.target as HTMLElement | null;
      // Preserve native undo/shortcuts inside metadata/title/find <input> or <select> fields
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT')) {
        return;
      }

      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if (key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Ctrl/Cmd+1..7 to rapidly switch element type (Final Draft / Highland style)
      const num = Number(key);
      if (num >= 1 && num <= SHORTCUT_ELEMENT_ORDER.length && activeElementId) {
        e.preventDefault();
        const nextType = SHORTCUT_ELEMENT_ORDER[num - 1];
        pushUndoSnapshot('structural');
        const next = elementsRef.current.map((el) =>
          el.id === activeElementId ? { ...el, type: nextType } : el
        );
        commitElements(next);
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [handleUndo, handleRedo, activeElementId, pushUndoSnapshot, commitElements]);

  const jumpToElement = useCallback(
    (elementId: string, selection?: { start: number; end: number }) => {
      setViewMode('script');
      const owningGroup = sceneGroups.find((g) =>
        g.items.some((item) => item.element.id === elementId)
      );
      if (owningGroup) {
        expandScene(owningGroup.id);
      }
      setActiveElementId(elementId);
      requestAnimationFrame(() => {
        const ta = textareaRefs.current[elementId];
        if (ta) {
          ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
          ta.focus();
          if (selection) {
            ta.setSelectionRange(selection.start, selection.end);
          } else {
            const len = ta.value.length;
            ta.setSelectionRange(len, len);
          }
        } else if (owningGroup?.headingElement) {
          sceneBlockRefs.current[owningGroup.headingElement.id]?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
        }
      });
    },
    [sceneGroups, expandScene]
  );

  const jumpToScene = useCallback(
    (sceneId: string) => {
      setViewMode('script');
      expandScene(sceneId);
      setActiveElementId(sceneId);
      setHighlightedSceneId(sceneId);
      requestAnimationFrame(() => {
        const node = sceneBlockRefs.current[sceneId];
        if (node) {
          node.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        textareaRefs.current[sceneId]?.focus();
      });
      window.setTimeout(() => {
        setHighlightedSceneId((curr) => (curr === sceneId ? null : curr));
      }, 1600);
    },
    [expandScene]
  );

  const handleNavigateMatch = (direction: 1 | -1) => {
    if (findMatches.length === 0) return;
    const nextIdx = (activeMatchIdx + direction + findMatches.length) % findMatches.length;
    setActiveMatchIdx(nextIdx);
    const match = findMatches[nextIdx];
    jumpToElement(match.elementId, { start: match.start, end: match.end });
  };

  const handleReplaceCurrentMatch = () => {
    if (findMatches.length === 0) return;
    const match = findMatches[activeMatchIdx] || findMatches[0];
    pushUndoSnapshot('structural');
    const next = elements.map((el) => {
      if (el.id !== match.elementId) return el;
      const updated = `${el.text.slice(0, match.start)}${replaceQuery}${el.text.slice(match.end)}`;
      return { ...el, text: updated.slice(0, SCREENPLAY_LIMITS.ELEMENT_TEXT_MAX) };
    });
    commitElements(next);
  };

  const handleReplaceAllMatches = () => {
    if (!findQuery || findMatches.length === 0) return;
    pushUndoSnapshot('structural');
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, matchCase ? 'g' : 'gi');
    const next = elements.map((el) => {
      if (!regex.test(el.text)) return el;
      regex.lastIndex = 0;
      return {
        ...el,
        text: el.text.replace(regex, replaceQuery).slice(0, SCREENPLAY_LIMITS.ELEMENT_TEXT_MAX),
      };
    });
    commitElements(next);
  };

  const handleChangeSceneMeta = (
    elementId: string,
    field: 'synopsis' | 'note',
    value: string
  ) => {
    const max = field === 'synopsis' ? SCREENPLAY_LIMITS.SYNOPSIS_MAX : SCREENPLAY_LIMITS.NOTE_MAX;
    pushUndoSnapshot('typing', `${elementId}_${field}`);
    const next = elements.map((el) =>
      el.id === elementId ? { ...el, [field]: value.slice(0, max) } : el
    );
    commitElements(next);
  };

  const handleChangeSceneDuration = (elementId: string, rawValue: string) => {
    const normalized = rawValue.replace(',', '.').trim();
    const parsed = normalized === '' ? undefined : parseFloat(normalized);
    const cleanDuration = sanitizeSceneDurationMin(parsed);
    pushUndoSnapshot('typing', `${elementId}_durationMin`);
    const next = elements.map((el) => {
      if (el.id !== elementId) return el;
      const updated: ScreenplayElement = { ...el };
      if (cleanDuration !== undefined) {
        updated.durationMin = cleanDuration;
      } else {
        delete updated.durationMin;
      }
      return updated;
    });
    commitElements(next);
  };

  // Smart Type autocomplete suggestions for the currently active Character or Scene Heading
  const smartSuggestions = useMemo(() => {
    if (!activeElement) return { kind: 'none' as const, items: [] as string[] };

    if (activeElement.type === 'character') {
      const raw = activeElement.text.trim().toUpperCase();
      const base = normalizeCharacterName(raw);
      const matches = knownCharacters
        .filter((name) => name !== base && (!raw || name.includes(raw)))
        .slice(0, 6);
      if (matches.length > 0) {
        return { kind: 'character' as const, items: matches };
      }
      // If character name is typed and has no extension yet, offer standard extensions
      if (base && !/\([^)]*\)$/.test(raw)) {
        return {
          kind: 'extension' as const,
          items: CHARACTER_EXTENSIONS.map((ext) => `${base}${ext}`),
        };
      }
      return { kind: 'none' as const, items: [] as string[] };
    }

    if (activeElement.type === 'scene_heading') {
      const raw = activeElement.text.trim().toUpperCase();
      const prefixMatch = raw.match(/^(INT\.\/EXT\.|EXT\.\/INT\.|I\/E\.|INT\.|EXT\.)\s*/i);
      const prefix = prefixMatch ? `${prefixMatch[1].toUpperCase()} ` : 'INT. ';
      const currentLoc = extractBaseLocation(raw);
      const matches = knownLocations
        .filter((loc) => loc !== currentLoc && (!currentLoc || loc.includes(currentLoc)))
        .slice(0, 5)
        .map((loc) => `${prefix}${loc} - DAY`);
      if (matches.length > 0) {
        return { kind: 'location' as const, items: matches };
      }
    }

    return { kind: 'none' as const, items: [] as string[] };
  }, [activeElement, knownCharacters, knownLocations]);

  const applySmartSuggestion = (value: string) => {
    if (!activeElement) return;
    pushUndoSnapshot('structural');
    const next = elements.map((el) =>
      el.id === activeElement.id ? { ...el, text: value } : el
    );
    commitElements(next);
    focusElement(activeElement.id, true);
  };

  const handleChangeText = (id: string, rawValue: string) => {
    const targetEl = elements.find((el) => el.id === id);
    const trimmed = rawValue.trim();
    const convertsToHeading =
      targetEl?.type === 'action' &&
      /^(INT\.|EXT\.|INT\.\/EXT\.|EXT\.\/INT\.|I\/E\.)\s/i.test(rawValue);
    const convertsToTransition =
      targetEl?.type === 'action' &&
      (/^FADE\s+IN:$/i.test(trimmed) ||
        /^FADE\s+OUT\.?$/i.test(trimmed) ||
        (/^[A-Z0-9\s]+TO:$/.test(trimmed) && trimmed.length <= 32));
    const convertsToParen =
      targetEl?.type === 'dialogue' && rawValue === '(';

    const didConvert = convertsToHeading || convertsToTransition || convertsToParen;
    pushUndoSnapshot(didConvert ? 'structural' : 'typing', id);

    const next = elements.map((el) => {
      if (el.id !== id) return el;
      let nextType = el.type;
      if (convertsToHeading) {
        nextType = 'scene_heading';
      } else if (convertsToTransition) {
        nextType = 'transition';
      } else if (convertsToParen) {
        nextType = 'parenthetical';
      }
      return {
        ...el,
        type: nextType,
        text: rawValue.slice(0, SCREENPLAY_LIMITS.ELEMENT_TEXT_MAX),
      };
    });
    commitElements(next);
  };

  const normalizeElementOnExit = (el: ScreenplayElement): ScreenplayElement => {
    const trimmed = el.text.trim();
    if (!trimmed) return el;
    if (
      el.type === 'scene_heading' ||
      el.type === 'character' ||
      el.type === 'transition' ||
      el.type === 'shot'
    ) {
      const upper = el.text.toUpperCase();
      return upper === el.text ? el : { ...el, text: upper };
    }
    if (el.type === 'parenthetical') {
      const inner = trimmed.replace(/^\(+|\)+$/g, '').trim();
      if (!inner) return el;
      const wrapped = `(${inner})`;
      return wrapped === el.text ? el : { ...el, text: wrapped };
    }
    return el;
  };

  const handleElementBlur = (el: ScreenplayElement) => {
    const normalized = normalizeElementOnExit(el);
    if (normalized === el) return;
    const next = elements.map((item) => (item.id === el.id ? normalized : item));
    commitElements(next);
  };

  // Change the format of the currently active paragraph (Google Docs Style picker behavior)
  const handleSetCurrentType = (type: ScreenplayElementType) => {
    setOpenMenu(null);
    pushUndoSnapshot('structural');
    if (activeElement) {
      const next = elements.map((el) =>
        el.id === activeElement.id ? { ...el, type } : el
      );
      commitElements(next);
      focusElement(activeElement.id);
      return;
    }
    const created = createScreenplayElement(type, type === 'scene_heading' ? 'INT. ' : '');
    commitElements([...elements, created]);
    focusElement(created.id);
  };

  // Create a complete new Scene Container (scene heading + starter action line) after the target scene
  const handleInsertNewScene = (prefix = 'INT. ', afterGroupIdx?: number) => {
    setOpenMenu(null);
    if (elements.length >= SCREENPLAY_LIMITS.MAX_ELEMENTS) return;
    pushUndoSnapshot('structural');

    const resolvedGroupIdx =
      afterGroupIdx !== undefined
        ? afterGroupIdx
        : activeGroupIndex >= 0
        ? activeGroupIndex
        : sceneGroups.length - 1;
    const insertAt =
      resolvedGroupIdx >= 0 && resolvedGroupIdx < sceneGroups.length
        ? sceneGroups[resolvedGroupIdx].endIndex
        : elements.length;

    const heading = createScreenplayElement('scene_heading', prefix);
    const toInsert =
      elements.length + 2 <= SCREENPLAY_LIMITS.MAX_ELEMENTS
        ? [heading, createScreenplayElement('action', '')]
        : [heading];

    const next = [
      ...elements.slice(0, insertAt),
      ...toInsert,
      ...elements.slice(insertAt),
    ];
    commitElements(next);
    focusElement(heading.id);
  };

  // Insert a screenplay element inside the active Scene Container (or create a new scene container)
  const handleInsertNewElement = (type: ScreenplayElementType, initialText = '') => {
    if (type === 'scene_heading') {
      handleInsertNewScene(initialText || 'INT. ');
      return;
    }

    setOpenMenu(null);
    if (elements.length >= SCREENPLAY_LIMITS.MAX_ELEMENTS) return;
    pushUndoSnapshot('structural');

    const targetGroup =
      activeGroupIndex >= 0 ? sceneGroups[activeGroupIndex] : sceneGroups[sceneGroups.length - 1];
    if (targetGroup) {
      expandScene(targetGroup.id);
    }

    // If current line is an empty non-heading block of another type inside the scene, convert it cleanly
    if (
      activeElement &&
      activeElement.type !== 'scene_heading' &&
      activeElement.text.trim().length === 0 &&
      activeElement.type !== type
    ) {
      const next = elements.map((el) =>
        el.id === activeElement.id ? { ...el, type, text: initialText } : el
      );
      commitElements(next);
      focusElement(activeElement.id);
      return;
    }

    const insertAfterIdx =
      activeIndex >= 0
        ? activeIndex
        : elements.length - 1;
    const created = createScreenplayElement(type, initialText);
    const next = [
      ...elements.slice(0, insertAfterIdx + 1),
      created,
      ...elements.slice(insertAfterIdx + 1),
    ];
    commitElements(next);
    focusElement(created.id);
  };

  // Remove a single body element inside a scene container
  const handleDeleteInnerBlock = (index: number) => {
    if (index < 0 || index >= elements.length) return;
    if (elements[index].type === 'scene_heading') return;
    pushUndoSnapshot('structural');
    const prevId = elements[Math.max(0, index - 1)]?.id;
    const next = elements.filter((_, i) => i !== index);
    commitElements(next);
    if (prevId) focusElement(prevId);
  };

  // Move an entire Scene Container (heading + all its action, character, dialogue, etc.) together
  const handleMoveScene = (fromGroupIdx: number, toGroupIdx: number) => {
    if (
      fromGroupIdx === toGroupIdx ||
      fromGroupIdx < 0 ||
      toGroupIdx < 0 ||
      fromGroupIdx >= sceneGroups.length ||
      toGroupIdx >= sceneGroups.length
    ) {
      return;
    }
    pushUndoSnapshot('structural');
    const reordered = [...sceneGroups];
    const [moved] = reordered.splice(fromGroupIdx, 1);
    reordered.splice(toGroupIdx, 0, moved);
    const next = reordered.flatMap((g) => g.items.map((item) => item.element));
    commitElements(next);
    const targetFocusId = moved.headingElement?.id || moved.items[0]?.element.id;
    if (targetFocusId) setActiveElementId(targetFocusId);
  };

  // Delete an entire Scene Container (heading + all its contents)
  const handleDeleteScene = (groupIdx: number) => {
    if (groupIdx < 0 || groupIdx >= sceneGroups.length) return;
    pushUndoSnapshot('structural');

    if (sceneGroups.length <= 1) {
      const freshHeading = createScreenplayElement('scene_heading', 'INT. ');
      const freshAction = createScreenplayElement('action', '');
      commitElements([freshHeading, freshAction]);
      focusElement(freshHeading.id);
      return;
    }

    const group = sceneGroups[groupIdx];
    const next = [
      ...elements.slice(0, group.startIndex),
      ...elements.slice(group.endIndex),
    ];
    commitElements(next);

    const fallbackGroup = sceneGroups[groupIdx > 0 ? groupIdx - 1 : groupIdx + 1];
    const fallbackId = fallbackGroup?.headingElement?.id || fallbackGroup?.items[0]?.element.id;
    if (fallbackId) focusElement(fallbackId);
  };

  const handleSceneDragStart = (e: React.DragEvent, groupIdx: number) => {
    setDragGroupIdx(groupIdx);
    setDropGroupIdx(groupIdx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(groupIdx));
  };

  const handleSceneDragOver = (e: React.DragEvent, groupIdx: number) => {
    if (dragGroupIdx === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropGroupIdx !== groupIdx) {
      setDropGroupIdx(groupIdx);
    }
  };

  const handleSceneDrop = (e: React.DragEvent, groupIdx: number) => {
    e.preventDefault();
    if (dragGroupIdx !== null && dragGroupIdx !== groupIdx) {
      handleMoveScene(dragGroupIdx, groupIdx);
    }
    setDragGroupIdx(null);
    setDropGroupIdx(null);
  };

  const handleSceneDragEnd = () => {
    setDragGroupIdx(null);
    setDropGroupIdx(null);
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    el: ScreenplayElement,
    index: number
  ) => {
    if (e.nativeEvent.isComposing) return;

    if (e.key === 'Tab') {
      e.preventDefault();
      pushUndoSnapshot('structural');
      const nextType: ScreenplayElementType =
        el.type === 'action' && !e.shiftKey
          ? 'character'
          : el.type === 'dialogue' && !e.shiftKey
          ? 'parenthetical'
          : cycleElementTypeOnTab(el.type);
      const next = elements.map((item) =>
        item.id === el.id ? { ...item, type: nextType } : item
      );
      commitElements(next);
      return;
    }

    // Standard screenplay Enter flow (Shift+Enter inserts a soft newline inside the block)
    if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (elements.length >= SCREENPLAY_LIMITS.MAX_ELEMENTS) return;

      const target = e.currentTarget;
      const selStart = target.selectionStart ?? el.text.length;
      const selEnd = target.selectionEnd ?? el.text.length;
      const before = el.text.slice(0, selStart);
      const after = el.text.slice(selEnd);

      pushUndoSnapshot('structural');

      // Pressing Enter on an empty non-heading/non-action block resets it cleanly to Action
      if (el.type !== 'scene_heading' && el.type !== 'action' && el.text.trim().length === 0) {
        const next = elements.map((item) =>
          item.id === el.id ? { ...item, type: 'action' as const } : item
        );
        commitElements(next);
        focusElement(el.id);
        return;
      }

      const normalizedCurrent = normalizeElementOnExit({ ...el, text: before });
      const nextType: ScreenplayElementType =
        el.type === 'transition' && /^FADE\s+OUT\.?$/i.test(el.text.trim())
          ? 'action'
          : getNextElementTypeOnEnter(el.type);
      const initialNextText =
        nextType === 'scene_heading' && !after.trim() ? 'INT. ' : after;
      const created = createScreenplayElement(nextType, initialNextText);

      const next = [
        ...elements.slice(0, index),
        normalizedCurrent,
        created,
        ...elements.slice(index + 1),
      ];
      commitElements(next);
      focusElement(created.id, nextType === 'scene_heading' && !after.trim());
      return;
    }

    if (
      e.key === 'Backspace' &&
      el.type !== 'scene_heading' &&
      el.text.length === 0 &&
      elements.length > 1
    ) {
      e.preventDefault();
      handleDeleteInnerBlock(index);
    }
  };

  const applySluglinePrefix = (prefix: string) => {
    if (!activeElement) return;
    pushUndoSnapshot('structural');
    const stripped = activeElement.text.replace(/^(INT\.\/EXT\.|INT\.|EXT\.|I\/E\.)\s*/i, '');
    const next = elements.map((el) =>
      el.id === activeElement.id
        ? { ...el, type: 'scene_heading' as const, text: `${prefix}${stripped}` }
        : el
    );
    commitElements(next);
    focusElement(activeElement.id);
  };

  const applySluglineTime = (suffix: string) => {
    if (!activeElement) return;
    pushUndoSnapshot('structural');
    const stripped = activeElement.text.replace(
      /\s*-\s*(DAY|NIGHT|CONTINUOUS|LATER|DUSK|DAWN)$/i,
      ''
    );
    const next = elements.map((el) =>
      el.id === activeElement.id
        ? { ...el, type: 'scene_heading' as const, text: `${stripped.trimEnd()}${suffix}` }
        : el
    );
    commitElements(next);
    focusElement(activeElement.id);
  };

  const applyTransitionPreset = (preset: string) => {
    if (!activeElement) return;
    pushUndoSnapshot('structural');
    const next = elements.map((el) =>
      el.id === activeElement.id
        ? { ...el, type: 'transition' as const, text: preset }
        : el
    );
    commitElements(next);
    focusElement(activeElement.id);
  };

  const handleCreateShot = async (sceneId: string) => {
    if (creatingForSceneId) return;
    setCreatingForSceneId(sceneId);
    try {
      await onCreateShotFromScene(script, sceneId, linkedBoard?.id);
    } finally {
      setCreatingForSceneId(null);
    }
  };

  const handleSceneContainerBackgroundClick = (group: ScreenplaySceneGroup) => {
    const lastItem = group.items[group.items.length - 1];
    if (!lastItem) return;
    if (lastItem.element.type === 'scene_heading' && elements.length < SCREENPLAY_LIMITS.MAX_ELEMENTS) {
      pushUndoSnapshot('structural');
      const created = createScreenplayElement('action', '');
      const next = [
        ...elements.slice(0, group.endIndex),
        created,
        ...elements.slice(group.endIndex),
      ];
      commitElements(next);
      focusElement(created.id);
      return;
    }
    focusElement(lastItem.element.id, true);
  };

  const handleBlankCanvasClick = () => {
    const last = elements[elements.length - 1];
    if (!last) {
      pushUndoSnapshot('structural');
      const heading = createScreenplayElement('scene_heading', 'INT. ');
      const action = createScreenplayElement('action', '');
      commitElements([heading, action]);
      focusElement(heading.id);
      return;
    }
    focusElement(last.id, true);
  };

  return (
    <div
      style={viewportStyle}
      className="fixed inset-0 h-[100dvh] z-20 flex flex-col bg-[var(--md-surface)] text-[var(--md-on-surface)] overflow-hidden"
    >
      {/* Always-Visible Pinned Top Chrome (Header + Format/Insert Toolbar + Optional Drawers) */}
      <div className="shrink-0 z-30 bg-[var(--md-surface)] border-b border-[var(--md-outline-variant)]/50 pt-safe">
      {/* Row 1: Compact Google Docs-style Document Header */}
      <header className="shrink-0 h-13 sm:h-15 lg:h-16 bg-[var(--md-surface)] px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackToLibrary}
            aria-label="Back to workspace"
            title="Back to folder"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="min-w-0 flex-1 flex items-center gap-3">
            <input
              type="text"
              value={script.title}
              maxLength={SCREENPLAY_LIMITS.TITLE_MAX}
              onChange={(e) => onUpdateScript({ title: e.target.value })}
              aria-label="Screenplay title"
              className="w-full max-w-[340px] md:max-w-[440px] xl:max-w-[560px] bg-transparent font-headline text-base sm:text-xl md:text-2xl lg:text-[28px] leading-tight tracking-tight text-[var(--md-on-surface)] focus:outline-none focus:bg-[var(--md-surface-container-low)] rounded-lg px-1.5 -mx-1.5 py-0.5 truncate"
            />
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[var(--md-on-surface-variant)] shrink-0 tabular-nums">
              {scenes.length} {scenes.length === 1 ? 'scene' : 'scenes'} · ~{script.pageCount}p
              {showSceneDurations && (
                <>
                  {' · '}
                  {stats.plannedSceneMinutes > 0
                    ? formatMinutes(stats.plannedSceneMinutes)
                    : `~${stats.estimatedMinutes} min`}
                </>
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
          {linkedBoard && (
            <button
              type="button"
              onClick={() => onOpenBoardFrame(linkedBoard.id)}
              className="hidden sm:inline-flex min-h-[34px] items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-bold hover:opacity-90 transition-opacity shrink-0"
            >
              <Clapperboard className="w-3.5 h-3.5" />
              <span className="hidden xl:inline max-w-[140px] truncate">{linkedBoard.title}</span>
              <ExternalLink className="w-3 h-3 opacity-75" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSceneDurations((v) => !v)}
            aria-pressed={showSceneDurations}
            aria-label={showSceneDurations ? 'Hide scene durations' : 'Show scene durations'}
            title={showSceneDurations ? 'Hide scene durations (min)' : 'Show scene durations (min)'}
            className={`min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] lg:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
              showSceneDurations
                ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span className="hidden xl:inline">Time</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNavigator((v) => !v)}
            aria-label="Toggle outline navigator"
            title="Outline, Cast & Stats"
            className={`min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] lg:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
              showNavigator
                ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <PanelLeft className="w-4 h-4" />
            <span className="hidden lg:inline">Outline</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'script' ? 'cards' : 'script'))}
            aria-label={viewMode === 'cards' ? 'Switch to script view' : 'Switch to beat board cards'}
            title={viewMode === 'cards' ? 'Script editor view' : 'Beat Board index cards'}
            className={`min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] lg:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
              viewMode === 'cards'
                ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            {viewMode === 'cards' ? (
              <FileText className="w-4 h-4" />
            ) : (
              <LayoutGrid className="w-4 h-4" />
            )}
            <span className="hidden lg:inline">{viewMode === 'cards' ? 'Script' : 'Cards'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setViewMode('script');
              setShowFindBar((v) => {
                const next = !v;
                if (next) requestAnimationFrame(() => findInputRef.current?.focus());
                return next;
              });
            }}
            aria-label="Find and replace"
            title="Find & Replace (Ctrl+F)"
            className={`hidden sm:inline-flex min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] rounded-full items-center justify-center text-xs font-bold transition-colors ${
              showFindBar
                ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>

          {viewMode === 'script' && sceneGroups.length > 1 && (
            <button
              type="button"
              onClick={handleToggleCollapseAll}
              aria-label={allScenesCollapsed ? 'Maximize all scenes' : 'Minimize all scenes'}
              title={allScenesCollapsed ? 'Maximize all scenes' : 'Minimize all scenes'}
              className={`hidden sm:inline-flex min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] lg:px-3 rounded-full items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
                allScenesCollapsed
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              {allScenesCollapsed ? (
                <ChevronsUpDown className="w-4 h-4" />
              ) : (
                <ChevronsDownUp className="w-4 h-4" />
              )}
              <span className="hidden lg:inline">
                {allScenesCollapsed ? 'Expand' : 'Minimize'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowMetaDrawer((v) => !v)}
            aria-label="Title page and storyboard link"
            title="Title page & storyboard link"
            className={`min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] lg:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
              showMetaDrawer
                ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden lg:inline">Info</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            title="Settings"
            className="min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] transition-colors"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Row 2: Google Docs-style Pill Toolbar (Undo/Redo | Style Dropdown | + Insert & Quick Insert | Slugline/Preset) */}
      {viewMode === 'script' && (
      <div ref={toolbarRef} className="shrink-0 px-3 sm:px-5 pb-2.5">
        <div className="relative mx-auto max-w-[1160px] rounded-full bg-[var(--md-surface-container)] px-2 sm:px-3 py-1 flex items-center gap-1 sm:gap-1.5">
          {/* 0. Undo / Redo (matches Storyboard StudioWorkspace) */}
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            className="min-h-[32px] min-w-[32px] rounded-full flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-30 transition-colors shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
            className="min-h-[32px] min-w-[32px] rounded-full flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-30 transition-colors shrink-0"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <span aria-hidden="true" className="h-5 w-px bg-[var(--md-outline-variant)] shrink-0" />

          {/* 1. Google Docs-style "Format / Style" dropdown for the current line */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'style' ? null : 'style'))}
              aria-haspopup="menu"
              aria-expanded={openMenu === 'style'}
              title="Change format of current line (Tab)"
              className={`min-h-[34px] px-2.5 sm:px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                openMenu === 'style'
                  ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                  : 'text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
              }`}
            >
              <ActiveIcon className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
              <span className="sm:hidden">{activeMeta.shortLabel}</span>
              <span className="hidden sm:inline">{activeMeta.label}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>

            {openMenu === 'style' && (
              <div
                role="menu"
                aria-label="Format current line"
                className="absolute left-0 top-full mt-2 z-40 w-64 rounded-2xl bg-[var(--md-surface-container-high)] shadow-xl py-1.5"
              >
                <div className="px-3.5 py-1 text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                  Format current line
                </div>
                {SCREENPLAY_ELEMENT_META.map((item) => {
                  const Icon = ELEMENT_ICONS[item.type];
                  const isSelected = activeMeta.type === item.type;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      role="menuitem"
                      onClick={() => handleSetCurrentType(item.type)}
                      className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                        isSelected
                          ? 'bg-[var(--md-secondary-container)]/70 text-[var(--md-on-surface)]'
                          : 'text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-tight">{item.label}</div>
                          <div className="text-[10px] font-screenplay text-[var(--md-on-surface-variant)] truncate">
                            {ELEMENT_PREVIEW_HINT[item.type]}
                          </div>
                        </div>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-[var(--md-primary)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <span aria-hidden="true" className="h-5 w-px bg-[var(--md-outline-variant)] shrink-0" />

          {/* 2. Google Docs-style "+ Insert" dropdown for adding any new block below */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'insert' ? null : 'insert'))}
              aria-haspopup="menu"
              aria-expanded={openMenu === 'insert'}
              title="Insert new screenplay block"
              className={`min-h-[34px] px-2.5 sm:px-3 rounded-full inline-flex items-center gap-1 text-xs font-bold transition-colors whitespace-nowrap ${
                openMenu === 'insert'
                  ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                  : 'text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
              }`}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Insert</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>

            {openMenu === 'insert' && (
              <div
                role="menu"
                aria-label="Insert new screenplay element"
                className="absolute left-0 top-full mt-2 z-40 w-64 rounded-2xl bg-[var(--md-surface-container-high)] shadow-xl py-1.5"
              >
                <div className="px-3.5 py-1 text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                  Insert new block below
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleInsertNewElement('scene_heading', 'INT. ')}
                  className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left hover:bg-[var(--md-surface-container-highest)]"
                >
                  <Film className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight">New Scene (INT.)</div>
                    <div className="text-[10px] font-screenplay text-[var(--md-on-surface-variant)]">
                      INT. LOCATION - DAY
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleInsertNewElement('scene_heading', 'EXT. ')}
                  className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left hover:bg-[var(--md-surface-container-highest)]"
                >
                  <Film className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight">New Scene (EXT.)</div>
                    <div className="text-[10px] font-screenplay text-[var(--md-on-surface-variant)]">
                      EXT. LOCATION - NIGHT
                    </div>
                  </div>
                </button>
                <div className="my-1 border-t border-[var(--md-outline-variant)]/60" />
                {SCREENPLAY_ELEMENT_META.filter((m) => m.type !== 'scene_heading').map((item) => {
                  const Icon = ELEMENT_ICONS[item.type];
                  return (
                    <button
                      key={item.type}
                      type="button"
                      role="menuitem"
                      onClick={() => handleInsertNewElement(item.type, '')}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left hover:bg-[var(--md-surface-container-highest)]"
                    >
                      <Icon className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold leading-tight">New {item.label}</div>
                        <div className="text-[10px] font-screenplay text-[var(--md-on-surface-variant)] truncate">
                          {ELEMENT_PREVIEW_HINT[item.type]}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Quick 1-Click Insert Buttons on md+ (like Google Docs toolbar shortcuts) */}
          <div className="hidden md:flex min-w-0 items-center gap-0.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => handleInsertNewElement('scene_heading', 'INT. ')}
              title="Insert new Scene Heading"
              className="min-h-[32px] px-2.5 rounded-full text-xs text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Film className="w-3.5 h-3.5" />
              <span>Scene</span>
            </button>
            <button
              type="button"
              onClick={() => handleInsertNewElement('action', '')}
              title="Insert new Action block"
              className="min-h-[32px] px-2.5 rounded-full text-xs text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <AlignLeft className="w-3.5 h-3.5" />
              <span>Action</span>
            </button>
            <button
              type="button"
              onClick={() => handleInsertNewElement('character', '')}
              title="Insert new Character cue"
              className="min-h-[32px] px-2.5 rounded-full text-xs text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Character</span>
            </button>
            <button
              type="button"
              onClick={() => handleInsertNewElement('dialogue', '')}
              title="Insert new Dialogue block"
              className="min-h-[32px] px-2.5 rounded-full text-xs text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Dialogue</span>
            </button>
            <button
              type="button"
              onClick={() => handleInsertNewElement('parenthetical', '()')}
              title="Insert Parenthetical"
              className="hidden xl:inline-flex min-h-[32px] px-2.5 rounded-full text-xs text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] items-center gap-1 whitespace-nowrap"
            >
              <Parentheses className="w-3.5 h-3.5" />
              <span>Paren</span>
            </button>
          </div>

          {/* 4. Context-sensitive Slugline or Transition shortcuts inline on lg+ */}
          {activeElement?.type === 'scene_heading' && (
            <>
              <span
                aria-hidden="true"
                className="hidden lg:block h-5 w-px bg-[var(--md-outline-variant)] shrink-0"
              />
              <div className="hidden lg:flex min-w-0 items-center gap-1 overflow-x-auto">
                {SLUGLINE_PREFIXES.map((prefix) => (
                  <button
                    key={prefix}
                    type="button"
                    onClick={() => applySluglinePrefix(prefix)}
                    className="px-2 py-1 rounded-full text-[11px] font-screenplay font-bold text-[var(--md-on-surface)] hover:bg-[var(--md-secondary-container)] whitespace-nowrap shrink-0"
                  >
                    {prefix.trim()}
                  </button>
                ))}
                {SLUGLINE_TIMES.slice(0, 2).map((suffix) => (
                  <button
                    key={suffix}
                    type="button"
                    onClick={() => applySluglineTime(suffix)}
                    className="px-2 py-1 rounded-full text-[11px] font-screenplay text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-secondary-container)] whitespace-nowrap shrink-0"
                  >
                    {suffix.replace(' - ', '')}
                  </button>
                ))}
              </div>
            </>
          )}

          {activeElement?.type === 'transition' && (
            <>
              <span
                aria-hidden="true"
                className="hidden lg:block h-5 w-px bg-[var(--md-outline-variant)] shrink-0"
              />
              <div className="hidden lg:flex min-w-0 items-center gap-1 overflow-x-auto">
                {TRANSITION_PRESETS.slice(0, 3).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyTransitionPreset(preset)}
                    className="px-2 py-1 rounded-full text-[11px] font-screenplay text-[var(--md-on-surface)] hover:bg-[var(--md-secondary-container)] whitespace-nowrap shrink-0"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Find & Replace Bar (Ctrl/Cmd+F) */}
        {showFindBar && (
          <div className="mt-2 mx-auto max-w-[1160px] rounded-2xl bg-[var(--md-surface-container-low)] px-3 py-2 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={findInputRef}
                  type="text"
                  value={findQuery}
                  onChange={(e) => setFindQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleNavigateMatch(e.shiftKey ? -1 : 1);
                    } else if (e.key === 'Escape') {
                      setShowFindBar(false);
                    }
                  }}
                  placeholder="Find in script..."
                  aria-label="Find in script"
                  className="w-full pl-8 pr-3 py-1.5 rounded-full bg-[var(--md-surface-card)] text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/55 focus:outline-none"
                />
              </div>

              <span className="text-[11px] text-[var(--md-on-surface-variant)] tabular-nums px-1.5 shrink-0">
                {findQuery
                  ? findMatches.length > 0
                    ? `${activeMatchIdx + 1} / ${findMatches.length}`
                    : '0 / 0'
                  : ''}
              </span>

              <button
                type="button"
                disabled={findMatches.length === 0}
                onClick={() => handleNavigateMatch(-1)}
                aria-label="Previous match"
                title="Previous match (Shift+Enter)"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-30"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={findMatches.length === 0}
                onClick={() => handleNavigateMatch(1)}
                aria-label="Next match"
                title="Next match (Enter)"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-30"
              >
                <ChevronDown className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setMatchCase((v) => !v)}
                aria-pressed={matchCase}
                title="Match case"
                className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-bold transition-colors ${
                  matchCase
                    ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                    : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
                }`}
              >
                Aa
              </button>

              <button
                type="button"
                onClick={() => setShowReplaceRow((v) => !v)}
                aria-pressed={showReplaceRow}
                title="Toggle replace"
                className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
                  showReplaceRow
                    ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                    : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
                }`}
              >
                <Replace className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Replace</span>
              </button>

              <button
                type="button"
                onClick={() => setShowFindBar(false)}
                aria-label="Close find bar"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {showReplaceRow && (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  value={replaceQuery}
                  onChange={(e) => setReplaceQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleReplaceCurrentMatch();
                    }
                  }}
                  placeholder="Replace with..."
                  aria-label="Replace with"
                  className="flex-1 min-w-[160px] px-3 py-1.5 rounded-full bg-[var(--md-surface-card)] text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/55 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={findMatches.length === 0}
                  onClick={handleReplaceCurrentMatch}
                  className="min-h-[32px] px-3 rounded-full bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-[11px] font-bold text-[var(--md-on-surface)] disabled:opacity-35 transition-colors"
                >
                  Replace
                </button>
                <button
                  type="button"
                  disabled={findMatches.length === 0}
                  onClick={handleReplaceAllMatches}
                  className="min-h-[32px] px-3 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[11px] font-bold hover:opacity-90 disabled:opacity-35 transition-opacity"
                >
                  Replace All
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* Collapsible Title Page Metadata & Linked Storyboard Drawer */}
      {showMetaDrawer && (
        <div className="shrink-0 bg-[var(--md-surface-container-low)] border-y border-[var(--md-outline-variant)]/70 px-4 sm:px-6 py-3.5">
          <div className="max-w-[816px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block">
              <span className="block text-[10px] uppercase tracking-widest text-[var(--md-on-surface-variant)] mb-1">
                Written By
              </span>
              <input
                type="text"
                value={script.author}
                maxLength={SCREENPLAY_LIMITS.AUTHOR_MAX}
                onChange={(e) => onUpdateScript({ author: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[var(--md-surface-card)] text-xs focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-[10px] uppercase tracking-widest text-[var(--md-on-surface-variant)] mb-1">
                Draft Label
              </span>
              <input
                type="text"
                value={script.draftLabel}
                maxLength={SCREENPLAY_LIMITS.DRAFT_LABEL_MAX}
                onChange={(e) => onUpdateScript({ draftLabel: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[var(--md-surface-card)] text-xs focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-[10px] uppercase tracking-widest text-[var(--md-on-surface-variant)] mb-1">
                Contact (Title Page)
              </span>
              <input
                type="text"
                value={script.contact}
                maxLength={SCREENPLAY_LIMITS.CONTACT_MAX}
                onChange={(e) => onUpdateScript({ contact: e.target.value })}
                placeholder="Email or production office"
                className="w-full px-3 py-2 rounded-xl bg-[var(--md-surface-card)] text-xs focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-[10px] uppercase tracking-widest text-[var(--md-on-surface-variant)] mb-1">
                Linked Storyboard
              </span>
              <select
                value={script.linkedBoardId || ''}
                onChange={(e) => onUpdateScript({ linkedBoardId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[var(--md-surface-card)] text-xs focus:outline-none"
              >
                <option value="">No linked storyboard</option>
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      </div>

      {/* Main Workspace Area: Collapsible Navigator + Script Editor or Beat Board */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        <ScreenplayNavigator
          isOpen={showNavigator}
          scenes={scenes}
          stats={stats}
          activeSceneId={activeSceneId}
          linkedShotCountByScene={linkedShotCountByScene}
          showSceneDurations={showSceneDurations}
          onSelectScene={jumpToScene}
          onSelectElement={(elId) => jumpToElement(elId)}
          onAddScene={() => handleInsertNewScene('INT. ', sceneGroups.length - 1)}
          onClose={() => setShowNavigator(false)}
        />

        {viewMode === 'cards' ? (
          <ScreenplayBeatBoard
            sceneGroups={sceneGroups}
            activeGroupIndex={activeGroupIndex}
            linkedShotsByScene={linkedShotsByScene}
            showSceneDurations={showSceneDurations}
            onOpenSceneInScript={jumpToScene}
            onUpdateSceneHeading={handleChangeText}
            onUpdateSceneSynopsis={(elId, syn) => handleChangeSceneMeta(elId, 'synopsis', syn)}
            onUpdateSceneDuration={handleChangeSceneDuration}
            onMoveScene={handleMoveScene}
            onDeleteScene={handleDeleteScene}
            onAddScene={() => handleInsertNewScene('INT. ', sceneGroups.length - 1)}
          />
        ) : (
      /* Scene-Container Screenplay Writing Surface */
      <div
        className="flex-1 overflow-y-auto overscroll-contain bg-[var(--md-surface)]"
        onClick={(e) => {
          if (e.target === e.currentTarget) handleBlankCanvasClick();
        }}
      >
        <div className="mx-auto w-full max-w-[840px] px-3 sm:px-6 pt-5 sm:pt-8 pb-16 sm:pb-24 min-h-full space-y-5">
          {sceneGroups.map((group, groupIdx) => {
            const isGroupActive = groupIdx === activeGroupIndex;
            const isCollapsed = Boolean(collapsedSceneIds[group.id]);
            const isHighlighted =
              group.headingElement !== null && highlightedSceneId === group.headingElement.id;
            const isDragging = dragGroupIdx === groupIdx;
            const isDropTarget =
              dropGroupIdx === groupIdx && dragGroupIdx !== null && dragGroupIdx !== groupIdx;
            const headingSummary =
              group.headingElement?.text.trim().toUpperCase() ||
              (group.sceneNumber !== null ? `SCENE ${group.sceneNumber}` : 'OPENING');
            const bodyBlockCount = Math.max(
              0,
              group.items.length - (group.headingElement ? 1 : 0)
            );
            const firstBodyPreview =
              group.items.find((item) => item.element.type !== 'scene_heading' && item.element.text.trim())
                ?.element.text.trim() || '';

            return (
              <section
                key={group.id}
                ref={
                  group.headingElement
                    ? (node) => {
                        sceneBlockRefs.current[group.headingElement!.id] = node;
                      }
                    : undefined
                }
                onDragOver={(e) => handleSceneDragOver(e, groupIdx)}
                onDrop={(e) => handleSceneDrop(e, groupIdx)}
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    if (isCollapsed) {
                      expandScene(group.id);
                    } else {
                      handleSceneContainerBackgroundClick(group);
                    }
                  }
                }}
                className={`group/scene relative rounded-[24px] px-4 sm:px-10 transition-all ${
                  isCollapsed ? 'py-3 sm:py-3.5' : 'py-4 sm:py-6'
                } ${
                  isDragging ? 'opacity-50 scale-[0.99]' : ''
                } ${
                  isDropTarget
                    ? 'bg-[var(--md-secondary-container)]/50 shadow-md'
                    : isHighlighted
                    ? 'bg-[var(--md-primary-container)]/35 shadow-sm'
                    : isGroupActive && !isCollapsed
                    ? 'bg-[var(--md-surface-card)] shadow-sm'
                    : 'bg-[var(--md-surface-container-low)]/80 hover:bg-[var(--md-surface-container-low)]'
                }`}
              >
                {/* Scene Container Header Bar: drag handle + minimize/maximize + scene label + duration + Move Up / Move Down / Delete */}
                <div
                  draggable
                  onDragStart={(e) => handleSceneDragStart(e, groupIdx)}
                  onDragEnd={handleSceneDragEnd}
                  title="Drag to reorder scene"
                  className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 cursor-grab active:cursor-grabbing select-none ${
                    isCollapsed ? '' : 'pb-2.5 mb-2'
                  }`}
                >
                  <div className="order-1 min-w-0 flex-1 flex items-center gap-1.5 overflow-hidden">
                    <GripVertical className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] opacity-45 group-hover/scene:opacity-85 transition-opacity shrink-0" />

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSceneCollapsed(group.id);
                      }}
                      aria-expanded={!isCollapsed}
                      aria-label={isCollapsed ? 'Maximize scene' : 'Minimize scene'}
                      title={isCollapsed ? 'Maximize scene' : 'Minimize scene'}
                      className="min-w-0 max-w-full flex items-center gap-1.5 py-0.5 pr-1.5 rounded-lg text-left hover:bg-[var(--md-surface-container-high)]/70 transition-colors overflow-hidden"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0" />
                      )}
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider tabular-nums shrink-0 ${
                          isGroupActive && !isCollapsed
                            ? 'text-[var(--md-primary)]'
                            : 'text-[var(--md-on-surface-variant)]'
                        }`}
                      >
                        {group.sceneNumber !== null ? `Scene ${group.sceneNumber}` : 'Opening'}
                      </span>

                      <span className="text-[10px] text-[var(--md-on-surface-variant)]/70 tabular-nums shrink-0">
                        p. {group.pageNumber}
                      </span>

                      {isCollapsed && showSceneDurations && group.headingElement?.durationMin !== undefined && (
                        <>
                          <span aria-hidden="true" className="hidden sm:inline text-[var(--md-outline)] shrink-0">
                            ·
                          </span>
                          <span className="hidden sm:inline-flex items-center gap-0.5 text-[11px] font-bold text-[var(--md-primary)] tabular-nums shrink-0">
                            <Clock className="w-3 h-3" />
                            {formatMinutes(group.headingElement.durationMin)}
                          </span>
                        </>
                      )}

                      {isCollapsed && (
                        <>
                          <span aria-hidden="true" className="text-[var(--md-outline)] shrink-0">
                            ·
                          </span>
                          <span className="font-screenplay text-xs sm:text-sm font-bold text-[var(--md-on-surface)] truncate min-w-0">
                            {headingSummary}
                          </span>
                          {firstBodyPreview && (
                            <span className="hidden md:inline font-screenplay text-xs text-[var(--md-on-surface-variant)]/75 truncate max-w-[240px]">
                              — {firstBodyPreview}
                            </span>
                          )}
                          {!firstBodyPreview && bodyBlockCount > 0 && (
                            <span className="hidden sm:inline text-[11px] text-[var(--md-on-surface-variant)]/70 shrink-0 tabular-nums">
                              ({bodyBlockCount})
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  </div>

                  {/* Scene Duration Input: dedicated sub-row on mobile (< sm), inline before actions on sm+ */}
                  {!isCollapsed && showSceneDurations && group.headingElement && (
                    <div className="order-3 w-full pl-5 pt-0.5 sm:order-2 sm:w-auto sm:pl-0 sm:pt-0 sm:mr-1 flex items-center">
                      <label
                        draggable={false}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        title="Scene duration in minutes"
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--md-surface-container)]/85 hover:bg-[var(--md-surface-container-high)] text-[11px] text-[var(--md-on-surface-variant)] cursor-text shrink-0 transition-colors"
                      >
                        <Clock className="w-3 h-3 text-[var(--md-primary)] shrink-0" />
                        <input
                          type="number"
                          min={0}
                          max={SCREENPLAY_LIMITS.MAX_SCENE_DURATION_MIN}
                          step={0.5}
                          value={group.headingElement.durationMin ?? ''}
                          onChange={(e) =>
                            handleChangeSceneDuration(group.headingElement!.id, e.target.value)
                          }
                          placeholder="0"
                          aria-label={`Scene ${group.sceneNumber ?? ''} duration in minutes`}
                          className="w-11 bg-transparent text-right text-[11px] font-bold text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/45 focus:outline-none tabular-nums"
                        />
                        <span className="text-[10px]">min</span>
                      </label>
                    </div>
                  )}

                  {/* Collapsed mobile duration readout on its own clean sub-row */}
                  {isCollapsed && showSceneDurations && group.headingElement?.durationMin !== undefined && (
                    <div className="order-3 w-full pl-5 sm:hidden flex items-center">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--md-primary)] tabular-nums">
                        <Clock className="w-3 h-3" />
                        {formatMinutes(group.headingElement.durationMin)}
                      </span>
                    </div>
                  )}

                  <div
                    className={`order-2 sm:order-3 flex items-center gap-0.5 shrink-0 transition-opacity ${
                      isGroupActive || isCollapsed
                        ? 'opacity-100'
                        : 'opacity-65 sm:opacity-0 sm:group-hover/scene:opacity-100 sm:focus-within:opacity-100'
                    }`}
                  >
                    {group.headingElement && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isCollapsed) expandScene(group.id);
                          toggleSceneNote(group.id);
                        }}
                        aria-label="Toggle scene beat and note"
                        title="Scene beat & note"
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                          openNoteSceneIds[group.id] ||
                          group.headingElement.synopsis?.trim() ||
                          group.headingElement.note?.trim()
                            ? 'text-[var(--md-primary)] bg-[var(--md-primary-container)]/50'
                            : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                        }`}
                      >
                        <StickyNote className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={groupIdx === 0}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMoveScene(groupIdx, groupIdx - 1);
                      }}
                      aria-label="Move scene up"
                      title="Move scene up"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-25 transition-colors"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={groupIdx === sceneGroups.length - 1}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMoveScene(groupIdx, groupIdx + 1);
                      }}
                      aria-label="Move scene down"
                      title="Move scene down"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-25 transition-colors"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteScene(groupIdx);
                      }}
                      aria-label="Delete scene"
                      title="Delete scene"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Optional Scene Beat Summary, Script Note & Duration Drawer */}
                {!isCollapsed && group.headingElement && openNoteSceneIds[group.id] && (
                  <div className="mb-3 p-3 rounded-2xl bg-[var(--md-surface-container)]/70 grid grid-cols-1 sm:grid-cols-[1fr_1fr_132px] gap-2.5">
                    <label className="block">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)] mb-1">
                        Beat Summary (Index Card)
                      </span>
                      <input
                        type="text"
                        value={group.headingElement.synopsis || ''}
                        maxLength={SCREENPLAY_LIMITS.SYNOPSIS_MAX}
                        onChange={(e) =>
                          handleChangeSceneMeta(group.headingElement!.id, 'synopsis', e.target.value)
                        }
                        placeholder="What changes in this scene?"
                        className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--md-surface-card)] text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/50 focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)] mb-1">
                        Script Note
                      </span>
                      <input
                        type="text"
                        value={group.headingElement.note || ''}
                        maxLength={SCREENPLAY_LIMITS.NOTE_MAX}
                        onChange={(e) =>
                          handleChangeSceneMeta(group.headingElement!.id, 'note', e.target.value)
                        }
                        placeholder="Revision reminder, prop, or pacing note..."
                        className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--md-surface-card)] text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/50 focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)] mb-1">
                        Duration (min)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={SCREENPLAY_LIMITS.MAX_SCENE_DURATION_MIN}
                        step={0.5}
                        value={group.headingElement.durationMin ?? ''}
                        onChange={(e) =>
                          handleChangeSceneDuration(group.headingElement!.id, e.target.value)
                        }
                        placeholder="0"
                        className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--md-surface-card)] text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/50 focus:outline-none tabular-nums"
                      />
                    </label>
                  </div>
                )}

                {/* Unified Scene Content: Scene Heading + Action, Character, Parenthetical, Dialogue, Transition, Shot */}
                {!isCollapsed && (
                <div className="space-y-0">
                  {group.items.map(({ element: el, index }, itemIdx) => {
                    const prevType = itemIdx > 0 ? group.items[itemIdx - 1].element.type : null;
                    const isActive = el.id === activeElementId;
                    const isScene = el.type === 'scene_heading';
                    const meta = SCREENPLAY_ELEMENT_META.find((m) => m.type === el.type);
                    const sceneLinks = isScene ? linkedShotsByScene[el.id] || [] : [];

                    return (
                      <div
                        key={el.id}
                        className={`group/block relative ${getElementTopSpacing(el.type, prevType)}`}
                      >
                        <textarea
                          ref={(node) => {
                            textareaRefs.current[el.id] = node;
                          }}
                          rows={1}
                          value={el.text}
                          onFocus={() => setActiveElementId(el.id)}
                          onBlur={() => handleElementBlur(el)}
                          onChange={(e) => handleChangeText(el.id, e.target.value)}
                          onKeyDown={(e) => handleKeyDown(e, el, index)}
                          placeholder={meta?.placeholder}
                          aria-label={`${meta?.label || 'Element'} ${index + 1}`}
                          className={`w-full bg-transparent resize-none overflow-hidden focus:outline-none font-screenplay text-[15px] sm:text-[16px] leading-[1.45] placeholder:text-[var(--md-on-surface-variant)]/35 ${
                            !isScene ? 'pr-7' : ''
                          } ${getElementLayoutClasses(el.type, el.text)}`}
                        />

                        {/* Quiet single-block remove button inside the scene (non-heading blocks only) */}
                        {!isScene && group.items.length > 1 && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleDeleteInnerBlock(index)}
                            aria-label={`Remove ${meta?.label || 'block'}`}
                            title={`Remove ${meta?.shortLabel || 'block'}`}
                            className={`absolute right-0 top-0.5 w-6 h-6 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] transition-opacity ${
                              isActive
                                ? 'opacity-55 hover:opacity-100'
                                : 'opacity-0 group-hover/block:opacity-55 hover:!opacity-100'
                            }`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}

                        {/* Quiet Bidirectional Scene <-> Storyboard Cross-Reference Strip */}
                        {isScene && (
                          <div className="mt-1.5 mb-2 flex flex-col gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {sceneLinks.map(({ board, frame }) => (
                                <div
                                  key={`${board.id}_${frame.id}`}
                                  className="inline-flex items-center gap-2 pr-1.5 pl-1.5 py-1 rounded-xl bg-[var(--md-surface-container-low)] hover:bg-[var(--md-surface-container)] transition-colors"
                                >
                                  <button
                                    type="button"
                                    onClick={() => onOpenBoardFrame(board.id, frame.id)}
                                    className="inline-flex items-center gap-2 text-left"
                                    title={`Open ${frame.title} in ${board.title}`}
                                  >
                                    <div className="w-10 shrink-0">
                                      <FrameThumbnail
                                        strokes={frame.strokes}
                                        backgroundColor={frame.backgroundColor}
                                        aspectRatio={board.aspectRatio}
                                        className="rounded border border-black/10 dark:border-white/10"
                                      />
                                    </div>
                                    <div className="leading-tight">
                                      <div className="text-[10px] font-bold text-[var(--md-primary)] tabular-nums">
                                        #{String(frame.order + 1).padStart(2, '0')} · {frame.shotSize}
                                      </div>
                                      <div className="text-[11px] text-[var(--md-on-surface)] max-w-[120px] truncate">
                                        {frame.title}
                                      </div>
                                    </div>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void onLinkFrameToScene(board.id, frame.id, null)}
                                    aria-label={`Unlink ${frame.title}`}
                                    title="Unlink shot from scene"
                                    className="p-1 rounded-lg text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)]"
                                  >
                                    <Unlink className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}

                              {/* Create pre-filled storyboard shot from this scene */}
                              <button
                                type="button"
                                disabled={creatingForSceneId === el.id}
                                onClick={() => void handleCreateShot(el.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container)] transition-colors opacity-75 hover:opacity-100"
                              >
                                <Plus className="w-3 h-3" />
                                <span>
                                  {creatingForSceneId === el.id ? 'Adding shot...' : 'Storyboard shot'}
                                </span>
                              </button>

                              {/* Link an existing shot from candidate storyboard */}
                              {candidateBoard && candidateBoardFrames.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLinkingSceneId((curr) => (curr === el.id ? null : el.id))
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)] transition-colors opacity-75 hover:opacity-100"
                                >
                                  <Link2 className="w-3 h-3" />
                                  <span>Link shot</span>
                                </button>
                              )}
                            </div>

                            {/* Inline existing-shot picker */}
                            {linkingSceneId === el.id && candidateBoard && (
                              <div className="p-2.5 rounded-xl bg-[var(--md-surface-container-low)] space-y-2">
                                <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                                  Attach shot from {candidateBoard.title}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {candidateBoardFrames.map((frame) => {
                                    const alreadyLinkedHere =
                                      frame.linkedScriptId === script.id &&
                                      frame.linkedSceneId === el.id;
                                    return (
                                      <button
                                        key={frame.id}
                                        type="button"
                                        disabled={alreadyLinkedHere}
                                        onClick={async () => {
                                          await onLinkFrameToScene(candidateBoard.id, frame.id, {
                                            scriptId: script.id,
                                            sceneId: el.id,
                                            sceneHeading:
                                              el.text.trim().toUpperCase() ||
                                              `SCENE ${group.sceneNumber || ''}`.trim(),
                                          });
                                          setLinkingSceneId(null);
                                        }}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] transition-colors ${
                                          alreadyLinkedHere
                                            ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] opacity-70'
                                            : 'bg-[var(--md-surface)] hover:bg-[var(--md-secondary-container)]'
                                        }`}
                                      >
                                        #{String(frame.order + 1).padStart(2, '0')} {frame.title}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}
              </section>
            );
          })}

          {/* Add New Scene Container button */}
          <div className="pt-1 flex justify-center">
            <button
              type="button"
              onClick={() => handleInsertNewScene('INT. ', sceneGroups.length - 1)}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-xs font-bold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Scene</span>
            </button>
          </div>
        </div>
      </div>
        )}
      </div>

      {/* Docked Responsive Bottom Editing Bar (always reachable above mobile keyboard & anchored on desktop) */}
      <footer
        aria-label="Screenplay editing actions"
        className="shrink-0 z-20 bg-[var(--md-surface)]/95 backdrop-blur-md border-t border-[var(--md-outline-variant)]/60 pb-safe"
      >
        {/* Contextual 1-Tap Helpers (Slugline prefixes, Transition presets, Smart Type Cast/Location suggestions) */}
        {viewMode === 'script' &&
          (activeElement?.type === 'scene_heading' ||
            activeElement?.type === 'transition' ||
            smartSuggestions.items.length > 0) && (
            <div className="border-b border-[var(--md-outline-variant)]/40 px-2.5 sm:px-5 py-1.5 flex items-center gap-1.5 overflow-x-auto">
              {activeElement?.type === 'scene_heading' && (
                <div className="lg:hidden flex items-center gap-1 shrink-0">
                  {SLUGLINE_PREFIXES.map((prefix) => (
                    <button
                      key={prefix}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applySluglinePrefix(prefix)}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[var(--md-surface-container)] text-[11px] font-screenplay font-bold text-[var(--md-on-surface)] hover:bg-[var(--md-secondary-container)] whitespace-nowrap shrink-0"
                    >
                      {prefix.trim()}
                    </button>
                  ))}
                  {SLUGLINE_TIMES.map((suffix) => (
                    <button
                      key={suffix}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applySluglineTime(suffix)}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[var(--md-surface-container-low)] text-[11px] font-screenplay text-[var(--md-on-surface-variant)] hover:bg-[var(--md-secondary-container)] whitespace-nowrap shrink-0"
                    >
                      {suffix.trim()}
                    </button>
                  ))}
                </div>
              )}

              {activeElement?.type === 'transition' && (
                <div className="lg:hidden flex items-center gap-1 shrink-0">
                  {TRANSITION_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyTransitionPreset(preset)}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[var(--md-surface-container)] text-[11px] font-screenplay font-bold text-[var(--md-on-surface)] hover:bg-[var(--md-secondary-container)] whitespace-nowrap shrink-0"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              )}

              {smartSuggestions.items.length > 0 && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)] shrink-0">
                    {smartSuggestions.kind === 'location'
                      ? 'Locations'
                      : smartSuggestions.kind === 'extension'
                      ? 'Ext'
                      : 'Cast'}
                  </span>
                  {smartSuggestions.items.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applySmartSuggestion(suggestion)}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[var(--md-surface-container)] hover:bg-[var(--md-secondary-container)] hover:text-[var(--md-on-secondary-container)] text-[11px] font-screenplay font-bold text-[var(--md-on-surface)] whitespace-nowrap shrink-0 transition-colors"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

        {viewMode === 'script' ? (
          <>
            {/* Mobile & Small Tablet Bottom Editing Dock (< md): 1-tap insert, Tab-cycle & Export */}
            <div className="md:hidden px-2 py-1.5 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertNewElement('scene_heading', 'INT. ')}
                  aria-label="Insert scene heading"
                  className="min-h-[36px] px-2.5 rounded-xl bg-[var(--md-surface-container)] hover:bg-[var(--md-secondary-container)] text-[11px] font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Film className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
                  <span>Scene</span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertNewElement('action', '')}
                  aria-label="Insert action"
                  className="min-h-[36px] px-2.5 rounded-xl bg-[var(--md-surface-container-low)] hover:bg-[var(--md-surface-container-high)] text-[11px] font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <AlignLeft className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0" />
                  <span>Action</span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertNewElement('character', '')}
                  aria-label="Insert character"
                  className="min-h-[36px] px-2.5 rounded-xl bg-[var(--md-surface-container-low)] hover:bg-[var(--md-surface-container-high)] text-[11px] font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0" />
                  <span>Char</span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertNewElement('dialogue', '')}
                  aria-label="Insert dialogue"
                  className="min-h-[36px] px-2.5 rounded-xl bg-[var(--md-surface-container-low)] hover:bg-[var(--md-surface-container-high)] text-[11px] font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0" />
                  <span>Dialog</span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertNewElement('parenthetical', '()')}
                  aria-label="Insert parenthetical"
                  className="min-h-[36px] px-2.5 rounded-xl bg-[var(--md-surface-container-low)] hover:bg-[var(--md-surface-container-high)] text-[11px] font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Parentheses className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (!activeElement) return;
                    handleSetCurrentType(cycleElementTypeOnTab(activeElement.type));
                  }}
                  aria-label="Cycle element format"
                  title="Switch format of current line"
                  className="min-h-[36px] px-2.5 rounded-xl bg-[var(--md-surface-container-low)] hover:bg-[var(--md-surface-container-high)] text-[11px] font-bold text-[var(--md-on-surface-variant)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <ArrowRightToLine className="w-3.5 h-3.5 shrink-0" />
                  <span>Tab</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFindBar((v) => {
                      const next = !v;
                      if (next) requestAnimationFrame(() => findInputRef.current?.focus());
                      return next;
                    });
                  }}
                  aria-label="Find and replace"
                  className={`min-h-[36px] min-w-[36px] rounded-xl inline-flex items-center justify-center shrink-0 transition-colors ${
                    showFindBar
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'bg-[var(--md-surface-container-low)] text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenExport}
                aria-label="Export screenplay"
                title="Export PDF, FDX or Fountain"
                className="min-h-[36px] px-3 rounded-xl bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <FileDown className="w-3.5 h-3.5 shrink-0" />
                <span>Export</span>
              </button>
            </div>

            {/* Desktop Bottom Editing Bar (md+): Scene Actions | Clean Live Script Info | Export */}
            <div className="hidden md:flex items-center justify-between gap-4 px-5 py-2">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertNewScene('INT. ')}
                  className="min-h-[34px] px-3 rounded-xl bg-[var(--md-surface-container)] hover:bg-[var(--md-secondary-container)] hover:text-[var(--md-on-secondary-container)] text-xs font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 text-[var(--md-primary)]" />
                  <span>New Scene</span>
                </button>
                {activeGroupIndex >= 0 && sceneGroups[activeGroupIndex]?.headingElement && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const activeGroup = sceneGroups[activeGroupIndex];
                      if (!activeGroup) return;
                      expandScene(activeGroup.id);
                      toggleSceneNote(activeGroup.id);
                    }}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      openNoteSceneIds[sceneGroups[activeGroupIndex].id]
                        ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                        : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                    }`}
                  >
                    <StickyNote className="w-3.5 h-3.5" />
                    <span>Scene Note</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowFindBar((v) => {
                      const next = !v;
                      if (next) requestAnimationFrame(() => findInputRef.current?.focus());
                      return next;
                    });
                  }}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    showFindBar
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Find</span>
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[var(--md-on-surface-variant)] tabular-nums truncate">
                <span className="font-bold text-[var(--md-on-surface)]">{activeMeta.label}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {scenes.length} {scenes.length === 1 ? 'scene' : 'scenes'}
                </span>
                <span aria-hidden="true">·</span>
                <span>~{script.pageCount}p</span>
                {showSceneDurations && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {stats.plannedSceneMinutes > 0
                        ? formatMinutes(stats.plannedSceneMinutes)
                        : `~${stats.estimatedMinutes} min`}
                    </span>
                  </>
                )}
                <span aria-hidden="true" className="hidden xl:inline">
                  ·
                </span>
                <span className="hidden xl:inline">{stats.wordCount.toLocaleString()} words</span>
              </div>

              <button
                type="button"
                onClick={onOpenExport}
                className="min-h-[34px] px-4 rounded-xl bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Export PDF / FDX</span>
              </button>
            </div>
          </>
        ) : (
          /* Beat Board Bottom Editing Bar */
          <div className="px-3 sm:px-5 py-2 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => handleInsertNewScene('INT. ', sceneGroups.length - 1)}
              className="min-h-[36px] px-3.5 rounded-xl bg-[var(--md-surface-container)] hover:bg-[var(--md-secondary-container)] hover:text-[var(--md-on-secondary-container)] text-xs font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--md-primary)]" />
              <span>New Scene Card</span>
            </button>

            <div className="hidden sm:flex items-center gap-2 text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
              <span>
                {scenes.length} {scenes.length === 1 ? 'scene' : 'scenes'}
              </span>
              <span aria-hidden="true">·</span>
              <span>~{script.pageCount}p</span>
              {showSceneDurations && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {stats.plannedSceneMinutes > 0
                      ? formatMinutes(stats.plannedSceneMinutes)
                      : `~${stats.estimatedMinutes} min`}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenExport}
              className="min-h-[36px] px-4 rounded-xl bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
          </div>
        )}
      </footer>
    </div>
  );
};
