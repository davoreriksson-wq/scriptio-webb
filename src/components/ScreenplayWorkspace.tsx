import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignLeft,
  ArrowDown,
  ArrowLeft,
  ArrowRightToLine,
  ArrowUp,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Clapperboard,
  Clock,
  CornerDownLeft,
  ExternalLink,
  FileDown,
  FileText,
  Film,
  GripVertical,
  HelpCircle,
  Keyboard,
  LayoutGrid,
  Link2,
  MessageSquare,
  PanelLeft,
  Parentheses,
  Pencil,
  Plus,
  Redo2,
  Replace,
  Search,
  Settings,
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
import {
  ELEMENT_SHORTCUT_ORDER,
  getElementShortcutDigit,
  getFinalDraftTabTarget,
  getNextStepSuggestions,
  isMacPlatform,
  type NextStepSuggestion,
} from '../utils/screenplaySuggestions';
import { FrameThumbnail } from './FrameThumbnail';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { ScreenplayBeatBoard } from './ScreenplayBeatBoard';
import { ScreenplayNavigator } from './ScreenplayNavigator';
import { ScreenplayTitlePage } from './ScreenplayTitlePage';

interface ScreenplayWorkspaceProps {
  script: Screenplay;
  boards: Storyboard[];
  framesByBoard: Record<string, StoryboardFrame[]>;
  focusSceneId?: string | null;
  onClearFocusScene?: () => void;
  onBackToLibrary: () => void;
  onOpenHelp: () => void;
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
  onOpenHelp,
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
  const [editingHeaderTitle, setEditingHeaderTitle] = useState(false);
  const [showNavigator, setShowNavigator] = useState(false);
  const [viewMode, setViewMode] = useState<'script' | 'cards' | 'title'>('script');
  const [openMenu, setOpenMenu] = useState<'style' | 'insert' | null>(null);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [quickPickerOpen, setQuickPickerOpen] = useState(false);
  const [quickPickerIndex, setQuickPickerIndex] = useState(0);
  const [creatingForSceneId, setCreatingForSceneId] = useState<string | null>(null);
  const [highlightedSceneId, setHighlightedSceneId] = useState<string | null>(null);
  const [linkingSceneId, setLinkingSceneId] = useState<string | null>(null);
  const [openNoteSceneIds, setOpenNoteSceneIds] = useState<Record<string, boolean>>({});
  const isMac = useMemo(() => isMacPlatform(), []);
  const modKeyLabel = isMac ? '⌘' : 'Ctrl';
  const altKeyLabel = isMac ? '⌥' : 'Alt';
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
  const headerTitleContainerRef = useRef<HTMLDivElement | null>(null);
  const headerTitleTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const sceneBlockRefs = useRef<Record<string, HTMLElement | null>>({});

  // Auto-size & focus the multi-line header title editor when opened
  useEffect(() => {
    if (!editingHeaderTitle) return;
    const ta = headerTitleTextareaRef.current;
    if (ta) {
      ta.focus();
      const len = ta.value.length;
      ta.setSelectionRange(len, len);
      ta.style.height = 'auto';
      ta.style.height = `${ta.scrollHeight}px`;
    }
    const handlePointerDown = (e: MouseEvent) => {
      if (
        headerTitleContainerRef.current &&
        !headerTitleContainerRef.current.contains(e.target as Node)
      ) {
        setEditingHeaderTitle(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingHeaderTitle(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [editingHeaderTitle]);

  useEffect(() => {
    if (!editingHeaderTitle) return;
    const ta = headerTitleTextareaRef.current;
    if (ta) {
      ta.style.height = 'auto';
      ta.style.height = `${ta.scrollHeight}px`;
    }
  }, [script.title, editingHeaderTitle]);

  // Reset history & collapse state when switching to another screenplay
  useEffect(() => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    setUndoStack([]);
    setRedoStack([]);
    setCollapsedSceneIds({});
    setOpenNoteSceneIds({});
    setEditingHeaderTitle(false);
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

  // Context-aware next-step suggestions (Dialogue, Action, Parenthetical, Reply Character, etc.)
  const nextStepData = useMemo(
    () => getNextStepSuggestions(elements, activeIndex, knownCharacters),
    [elements, activeIndex, knownCharacters]
  );

  // Full ordered options for the inline Final Draft Quick-Picker (top context suggestions first, then remaining formats)
  const quickPickerItems = useMemo(() => {
    const items: NextStepSuggestion[] = [...nextStepData.suggestions];
    const coveredTypes = new Set(items.map((s) => s.type));
    for (const meta of SCREENPLAY_ELEMENT_META) {
      if (coveredTypes.has(meta.type)) continue;
      items.push({
        id: `picker-${meta.type}`,
        type: meta.type,
        label: meta.label,
        reason: ELEMENT_PREVIEW_HINT[meta.type],
        initialText:
          meta.type === 'scene_heading'
            ? 'INT. '
            : meta.type === 'parenthetical'
            ? '()'
            : undefined,
        shortcutDigit: getElementShortcutDigit(meta.type),
      });
    }
    return items;
  }, [nextStepData.suggestions]);

  // Identify the #1 quick-pivot suggestion triggered by Alt+Enter (first non-Enter-default suggestion)
  const altEnterSuggestion = useMemo(() => {
    if (nextStepData.suggestions.length === 0) return null;
    if (nextStepData.mode === 'switch') return nextStepData.suggestions[0];
    return (
      nextStepData.suggestions.find((s) => !s.isEnterDefault) || nextStepData.suggestions[0]
    );
  }, [nextStepData]);

  // Close inline quick picker when active element changes
  useEffect(() => {
    setQuickPickerOpen(false);
    setQuickPickerIndex(0);
  }, [activeElementId, viewMode]);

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

  const focusElement = useCallback(
    (id: string, caret: boolean | 'start' | 'end' | 'inside-parens' = true) => {
      setActiveElementId(id);
      requestAnimationFrame(() => {
        const ta = textareaRefs.current[id];
        if (!ta) return;
        ta.focus();
        if (caret === 'inside-parens') {
          const pos = ta.value.startsWith('(') ? 1 : ta.value.length;
          ta.setSelectionRange(pos, pos);
        } else if (caret === 'start' || caret === false) {
          ta.setSelectionRange(0, 0);
        } else {
          const len = ta.value.length;
          ta.setSelectionRange(len, len);
        }
      });
    },
    []
  );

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

  // Ref for latest shortcut callbacks so the global keydown listener stays lean and always fresh
  const shortcutActionsRef = useRef<{
    applyAltEnter: () => void;
    insertNewScene: () => void;
    moveActiveScene: (delta: -1 | 1) => void;
    toggleActiveSceneNote: () => void;
  }>({
    applyAltEnter: () => {},
    insertNewScene: () => {},
    moveActiveScene: () => {},
    toggleActiveSceneNote: () => {},
  });

  // Global Final Draft-inspired keyboard shortcuts
  useEffect(() => {
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target !== null &&
        (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA');
      const isNonScriptInput =
        target !== null && (target.tagName === 'INPUT' || target.tagName === 'SELECT');
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      // Open Keyboard Shortcuts Reference (Cmd/Ctrl + / or '?' when not typing)
      if ((mod && !e.altKey && (e.key === '/' || e.code === 'Slash')) || (!isTextInput && e.key === '?')) {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
        return;
      }

      if (showShortcutsModal) return;

      // Cmd/Ctrl + F -> Find; Cmd/Ctrl + H or Cmd/Ctrl + Shift + F -> Find & Replace
      if (mod && !e.altKey && (key === 'f' || key === 'h')) {
        e.preventDefault();
        setViewMode('script');
        setShowFindBar(true);
        if (key === 'h' || e.shiftKey) {
          setShowReplaceRow(true);
        }
        requestAnimationFrame(() => findInputRef.current?.focus());
        return;
      }

      // Cmd/Ctrl + P or Cmd/Ctrl + Shift + E -> Open Export PDF / FDX dialog
      if (mod && !e.altKey && (key === 'p' || (e.shiftKey && key === 'e'))) {
        e.preventDefault();
        onOpenExport();
        return;
      }

      // Cmd/Ctrl + \ or Cmd/Ctrl + Shift + O -> Toggle Outline / Cast / Stats Navigator
      if (mod && !e.altKey && (e.key === '\\' || e.code === 'Backslash' || (e.shiftKey && key === 'o'))) {
        e.preventDefault();
        setShowNavigator((v) => !v);
        return;
      }

      // Cmd/Ctrl + Shift + B -> Toggle Beat Board Cards / Script view
      if (mod && e.shiftKey && !e.altKey && key === 'b') {
        e.preventDefault();
        setViewMode((m) => (m === 'cards' ? 'script' : 'cards'));
        return;
      }

      // Cmd/Ctrl + Shift + N -> Insert New Scene
      if (mod && e.shiftKey && !e.altKey && key === 'n') {
        e.preventDefault();
        setViewMode('script');
        shortcutActionsRef.current.insertNewScene();
        return;
      }

      // Cmd/Ctrl + Shift + M -> Toggle Scene Beat & Note for active scene
      if (mod && e.shiftKey && !e.altKey && key === 'm') {
        e.preventDefault();
        setViewMode('script');
        shortcutActionsRef.current.toggleActiveSceneNote();
        return;
      }

      // Preserve native editing shortcuts inside non-script fields, header title editor, or non-script views
      if (isNonScriptInput || editingHeaderTitle || viewMode !== 'script') {
        return;
      }

      // Alt + Up / Down -> Move active scene up / down
      if (e.altKey && !mod && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        shortcutActionsRef.current.moveActiveScene(e.key === 'ArrowUp' ? -1 : 1);
        return;
      }

      // Alt + Enter -> Execute top smart next-step pivot suggestion
      if (e.altKey && !mod && e.key === 'Enter' && viewMode === 'script') {
        e.preventDefault();
        shortcutActionsRef.current.applyAltEnter();
        return;
      }

      // Cmd/Ctrl + Space -> Open inline Final Draft Next-Step Element Picker
      if (mod && !e.altKey && e.code === 'Space' && viewMode === 'script' && activeElementId) {
        e.preventDefault();
        setQuickPickerOpen((v) => !v);
        setQuickPickerIndex(0);
        return;
      }

      // Undo / Redo
      if (mod && !e.altKey && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if (mod && !e.altKey && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Final Draft Element Format Shortcuts: Alt+1..7, Cmd/Ctrl+1..7, or Cmd/Ctrl+Alt+1..7
      // Uses e.code (Digit1..Digit7) so macOS Option+1..7 works cleanly despite dead-key symbols
      if ((mod || e.altKey) && !e.shiftKey && viewMode === 'script' && activeElementId) {
        const digitMatch = /^Digit([1-7])$/.exec(e.code);
        const digit = digitMatch ? Number(digitMatch[1]) : Number(key);
        if (digit >= 1 && digit <= ELEMENT_SHORTCUT_ORDER.length) {
          e.preventDefault();
          const nextType = ELEMENT_SHORTCUT_ORDER[digit - 1];
          setQuickPickerOpen(false);
          pushUndoSnapshot('structural');
          const next = elementsRef.current.map((el) => {
            if (el.id !== activeElementId) return el;
            const nextText =
              nextType === 'parenthetical' && !el.text.trim()
                ? '()'
                : nextType === 'scene_heading' && !el.text.trim()
                ? 'INT. '
                : el.text;
            return { ...el, type: nextType, text: nextText };
          });
          commitElements(next);
          focusElement(
            activeElementId,
            nextType === 'parenthetical' ? 'inside-parens' : 'end'
          );
        }
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [
    handleUndo,
    handleRedo,
    activeElementId,
    viewMode,
    editingHeaderTitle,
    showShortcutsModal,
    onOpenExport,
    pushUndoSnapshot,
    commitElements,
    focusElement,
  ]);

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

  // Apply a context-aware Next-Step Suggestion (converts empty line or inserts new block below)
  const applyNextStepSuggestion = (suggestion: NextStepSuggestion) => {
    setOpenMenu(null);
    setQuickPickerOpen(false);
    setQuickPickerIndex(0);

    const caretMode = suggestion.type === 'parenthetical' ? 'inside-parens' : 'end';

    if (!activeElement) {
      handleInsertNewElement(suggestion.type, suggestion.initialText ?? '');
      return;
    }

    const isCurrentEmpty = activeElement.text.trim().length === 0;

    // If current line is empty (and not a scene heading), convert it directly instead of leaving an orphan blank line
    if (isCurrentEmpty && activeElement.type !== 'scene_heading') {
      pushUndoSnapshot('structural');
      const nextText =
        suggestion.initialText ??
        (suggestion.type === 'scene_heading'
          ? 'INT. '
          : suggestion.type === 'parenthetical'
          ? '()'
          : '');
      const next = elements.map((el) =>
        el.id === activeElement.id ? { ...el, type: suggestion.type, text: nextText } : el
      );
      commitElements(next);
      focusElement(activeElement.id, caretMode);
      return;
    }

    if (elements.length >= SCREENPLAY_LIMITS.MAX_ELEMENTS) return;
    pushUndoSnapshot('structural');

    const normalizedCurrent = normalizeElementOnExit(activeElement);
    const nextText =
      suggestion.initialText ??
      (suggestion.type === 'scene_heading'
        ? 'INT. '
        : suggestion.type === 'parenthetical'
        ? '()'
        : '');

    if (suggestion.type === 'scene_heading') {
      const heading = createScreenplayElement('scene_heading', nextText);
      const toInsert =
        elements.length + 2 <= SCREENPLAY_LIMITS.MAX_ELEMENTS
          ? [heading, createScreenplayElement('action', '')]
          : [heading];
      const next = [
        ...elements.slice(0, activeIndex),
        normalizedCurrent,
        ...toInsert,
        ...elements.slice(activeIndex + 1),
      ];
      commitElements(next);
      focusElement(heading.id, 'end');
      return;
    }

    const created = createScreenplayElement(suggestion.type, nextText);
    const next = [
      ...elements.slice(0, activeIndex),
      normalizedCurrent,
      created,
      ...elements.slice(activeIndex + 1),
    ];
    commitElements(next);
    focusElement(created.id, caretMode);
  };

  // Keep global shortcut ref synced with latest scene & suggestion handlers
  shortcutActionsRef.current = {
    applyAltEnter: () => {
      if (altEnterSuggestion) {
        applyNextStepSuggestion(altEnterSuggestion);
      }
    },
    insertNewScene: () => {
      handleInsertNewScene('INT. ');
    },
    moveActiveScene: (delta: -1 | 1) => {
      if (activeGroupIndex < 0) return;
      handleMoveScene(activeGroupIndex, activeGroupIndex + delta);
    },
    toggleActiveSceneNote: () => {
      if (activeGroupIndex < 0) return;
      const group = sceneGroups[activeGroupIndex];
      if (!group || !group.headingElement) return;
      expandScene(group.id);
      toggleSceneNote(group.id);
    },
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    el: ScreenplayElement,
    index: number
  ) => {
    if (e.nativeEvent.isComposing) return;

    // Inline Final Draft Next-Step Element Picker keyboard navigation
    if (quickPickerOpen && el.id === activeElementId) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setQuickPickerOpen(false);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setQuickPickerIndex((prev) => (prev + 1) % quickPickerItems.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setQuickPickerIndex((prev) => (prev - 1 + quickPickerItems.length) % quickPickerItems.length);
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        const chosen = quickPickerItems[quickPickerIndex] || quickPickerItems[0];
        if (chosen) applyNextStepSuggestion(chosen);
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && /^[1-7]$/.test(e.key)) {
        e.preventDefault();
        const targetType = ELEMENT_SHORTCUT_ORDER[Number(e.key) - 1];
        const match =
          quickPickerItems.find((item) => item.type === targetType) || {
            id: `pick-${targetType}`,
            type: targetType,
            label: targetType,
            reason: '',
            shortcutDigit: Number(e.key),
          };
        applyNextStepSuggestion(match);
        return;
      }
      // Typing any normal character dismisses the quick picker smoothly
      if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
        setQuickPickerOpen(false);
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      // Final Draft SmartType completion: Tab accepts top Cast/Location autocomplete when typing
      if (
        !e.shiftKey &&
        el.text.trim().length > 0 &&
        smartSuggestions.items.length > 0 &&
        (smartSuggestions.kind === 'character' || smartSuggestions.kind === 'location')
      ) {
        applySmartSuggestion(smartSuggestions.items[0]);
        return;
      }

      pushUndoSnapshot('structural');
      const nextType = getFinalDraftTabTarget(
        el.type,
        e.shiftKey,
        el.text.trim().length === 0
      );
      const nextText =
        nextType === 'parenthetical' && !el.text.trim()
          ? '()'
          : nextType === 'scene_heading' && !el.text.trim()
          ? 'INT. '
          : el.text;
      const next = elements.map((item) =>
        item.id === el.id ? { ...item, type: nextType, text: nextText } : item
      );
      commitElements(next);
      if (nextType === 'parenthetical' && !el.text.trim()) {
        focusElement(el.id, 'inside-parens');
      }
      return;
    }

    // Seamless block-to-block ArrowUp / ArrowDown navigation (Final Draft style)
    if (
      (e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
      !e.altKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.shiftKey
    ) {
      const target = e.currentTarget;
      const selStart = target.selectionStart ?? 0;
      const selEnd = target.selectionEnd ?? 0;
      if (selStart === selEnd) {
        if (e.key === 'ArrowUp' && index > 0) {
          const firstNewline = el.text.indexOf('\n');
          const onFirstLine = firstNewline === -1 || selStart <= firstNewline;
          if (onFirstLine && selStart === 0) {
            e.preventDefault();
            const prevEl = elements[index - 1];
            const prevGroup = sceneGroups.find((g) =>
              g.items.some((item) => item.element.id === prevEl.id)
            );
            if (prevGroup) expandScene(prevGroup.id);
            focusElement(prevEl.id, 'end');
            return;
          }
        }
        if (e.key === 'ArrowDown' && index < elements.length - 1) {
          const lastNewline = el.text.lastIndexOf('\n');
          const onLastLine = lastNewline === -1 || selStart > lastNewline;
          if (onLastLine && selStart === el.text.length) {
            e.preventDefault();
            const nextEl = elements[index + 1];
            const nextGroup = sceneGroups.find((g) =>
              g.items.some((item) => item.element.id === nextEl.id)
            );
            if (nextGroup) expandScene(nextGroup.id);
            focusElement(nextEl.id, 'start');
            return;
          }
        }
      }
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

      // Final Draft double-Enter on an empty Action line opens the inline Next-Step Quick Picker
      if (el.type === 'action' && el.text.trim().length === 0) {
        setQuickPickerOpen(true);
        setQuickPickerIndex(0);
        return;
      }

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
      focusElement(created.id, nextType === 'scene_heading' && !after.trim() ? 'end' : 'start');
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

          <div
            ref={headerTitleContainerRef}
            className="relative min-w-0 flex-1 flex items-center gap-3"
          >
            <button
              type="button"
              onClick={() => setEditingHeaderTitle((v) => !v)}
              aria-expanded={editingHeaderTitle}
              aria-label="Edit screenplay title"
              title={script.title || 'Click to edit screenplay title'}
              className={`group/title min-w-0 max-w-full inline-flex items-center gap-1.5 text-left rounded-lg px-2 -mx-2 py-1 transition-colors ${
                editingHeaderTitle
                  ? 'bg-[var(--md-surface-container-low)]'
                  : 'hover:bg-[var(--md-surface-container-low)]'
              }`}
            >
              <span className="font-headline text-base sm:text-xl md:text-2xl lg:text-[28px] leading-tight tracking-tight text-[var(--md-on-surface)] truncate">
                {script.title || 'Untitled Screenplay'}
              </span>
              <Pencil className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] opacity-45 group-hover/title:opacity-90 transition-opacity shrink-0" />
            </button>

            <span className="hidden xl:inline-flex items-center gap-1 text-[11px] text-[var(--md-on-surface-variant)] shrink-0 tabular-nums">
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

            {/* Full-Visibility Multi-Line Title Editor Popover (never clips long titles) */}
            {editingHeaderTitle && (
              <div
                role="dialog"
                aria-label="Edit screenplay title"
                className="fixed sm:absolute left-3 right-3 sm:left-0 sm:right-auto top-14 sm:top-full sm:mt-2 z-50 sm:w-[min(calc(100vw-3rem),640px)] rounded-2xl bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/80 shadow-2xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--md-on-surface-variant)]">
                    Screenplay Title
                  </span>
                  <span className="text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
                    {script.title.length} / {SCREENPLAY_LIMITS.TITLE_MAX}
                  </span>
                </div>

                <textarea
                  ref={headerTitleTextareaRef}
                  rows={1}
                  value={script.title}
                  maxLength={SCREENPLAY_LIMITS.TITLE_MAX}
                  onChange={(e) => {
                    const cleaned = e.target.value
                      .replace(/\r?\n/g, ' ')
                      .slice(0, SCREENPLAY_LIMITS.TITLE_MAX);
                    onUpdateScript({ title: cleaned });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      setEditingHeaderTitle(false);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setEditingHeaderTitle(false);
                    }
                  }}
                  placeholder="Enter full screenplay title..."
                  aria-label="Screenplay title"
                  className="w-full rounded-xl bg-[var(--md-surface-card)] px-3.5 py-2.5 font-headline text-lg sm:text-2xl leading-snug tracking-tight text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/45 resize-none overflow-hidden focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)]/45"
                />

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingHeaderTitle(false);
                      setViewMode('title');
                    }}
                    className="min-h-[34px] px-3 rounded-xl text-xs font-bold text-[var(--md-primary)] hover:bg-[var(--md-surface-container-highest)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Edit Title Page</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditingHeaderTitle(false)}
                    className="min-h-[34px] px-4 rounded-xl bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
          {linkedBoard && (
            <button
              type="button"
              onClick={() => onOpenBoardFrame(linkedBoard.id)}
              className="hidden sm:inline-flex min-h-[34px] items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] text-xs font-bold hover:opacity-90 transition-opacity shrink-0"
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
            onClick={() => setViewMode((m) => (m === 'cards' ? 'script' : 'cards'))}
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
            onClick={() => setViewMode((m) => (m === 'title' ? 'script' : 'title'))}
            aria-pressed={viewMode === 'title'}
            aria-label={viewMode === 'title' ? 'Return to screenplay editor' : 'Open visual title page editor'}
            title={viewMode === 'title' ? 'Back to script' : 'Visual Title Page & Storyboard Link'}
            className={`min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] lg:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
              viewMode === 'title'
                ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline">Title Page</span>
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="Hjälp – Så funkar det"
            title="Så funkar det"
            className="min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] transition-colors"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            title="Settings"
            className="min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] transition-colors"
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
                  const digit = getElementShortcutDigit(item.type);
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
                      <div className="flex items-center gap-1.5 shrink-0">
                        <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--md-surface-container)] text-[10px] font-mono text-[var(--md-on-surface-variant)] tabular-nums">
                          {altKeyLabel}+{digit}
                        </kbd>
                        {isSelected && <Check className="w-4 h-4 text-[var(--md-primary)] shrink-0" />}
                      </div>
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

      </div>

      {/* Main Workspace Area: Collapsible Navigator + Title Page, Beat Board, or Script Editor */}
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

        {viewMode === 'title' ? (
          <ScreenplayTitlePage
            script={script}
            stats={stats}
            boards={boards}
            showSceneDurations={showSceneDurations}
            onUpdateScript={onUpdateScript}
            onBackToScript={() => setViewMode('script')}
            onOpenExport={onOpenExport}
            onOpenBoard={(boardId) => onOpenBoardFrame(boardId)}
          />
        ) : viewMode === 'cards' ? (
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

                        {/* Inline Final Draft Quick-Picker (Ctrl/Cmd+Space or Enter on empty Action line) */}
                        {isActive && quickPickerOpen && (
                          <div
                            role="listbox"
                            aria-label="Suggested next screenplay element"
                            className="mt-1.5 w-full max-w-[300px] rounded-2xl bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/60 shadow-xl py-1.5 z-30 relative"
                          >
                            <div className="px-3 py-1 flex items-center justify-between text-[10px] text-[var(--md-on-surface-variant)]">
                              <span className="font-bold uppercase tracking-wider">
                                {nextStepData.mode === 'switch' ? 'Format this line' : 'Suggested next step'}
                              </span>
                              <span className="font-mono">↑↓ · ↵ · Esc</span>
                            </div>
                            {quickPickerItems.map((item, idx) => {
                              const ItemIcon = ELEMENT_ICONS[item.type];
                              const highlighted = idx === quickPickerIndex;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  role="option"
                                  aria-selected={highlighted}
                                  onMouseDown={(e) => e.preventDefault()}
                                  onMouseEnter={() => setQuickPickerIndex(idx)}
                                  onClick={() => applyNextStepSuggestion(item)}
                                  className={`w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left transition-colors ${
                                    highlighted
                                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                                      : 'text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)]'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <ItemIcon className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold leading-tight truncate">
                                        {item.label}
                                      </div>
                                      <div className="text-[10px] opacity-75 truncate">
                                        {item.reason}
                                      </div>
                                    </div>
                                  </div>
                                  <kbd className="px-1.5 py-0.5 rounded bg-[var(--md-surface-container)] text-[10px] font-mono text-[var(--md-on-surface-variant)] shrink-0 tabular-nums">
                                    {item.shortcutDigit}
                                  </kbd>
                                </button>
                              );
                            })}
                          </div>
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
          <div className="pt-1 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => handleInsertNewScene('INT. ', sceneGroups.length - 1)}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-xs font-bold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Scene</span>
            </button>
            <p className="text-[11px] text-center text-[var(--md-on-surface-variant)]/80 max-w-md">
              AI kan göra misstag. Granska viktig information och ange inga känsliga personuppgifter.
            </p>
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
        {/* Contextual Next-Step Suggestions + Slugline/Transition Presets + SmartType Cast/Location */}
        {viewMode === 'script' &&
          (nextStepData.suggestions.length > 0 ||
            activeElement?.type === 'scene_heading' ||
            activeElement?.type === 'transition' ||
            smartSuggestions.items.length > 0) && (
            <div className="border-b border-[var(--md-outline-variant)]/40 px-2.5 sm:px-5 py-1.5 flex items-center gap-2 overflow-x-auto">
              {/* Context-Aware Next-Step Suggestions (Dialogue, Action, Parenthetical, Reply Character, etc.) */}
              {nextStepData.suggestions.length > 0 && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)] shrink-0">
                    {nextStepData.mode === 'switch' ? 'Switch' : 'Next'}
                  </span>
                  {nextStepData.suggestions.map((suggestion) => {
                    const SuggestionIcon = ELEMENT_ICONS[suggestion.type];
                    const isAltEnterTarget = altEnterSuggestion?.id === suggestion.id;
                    return (
                      <button
                        key={suggestion.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applyNextStepSuggestion(suggestion)}
                        title={`${suggestion.reason} (${altKeyLabel}+${suggestion.shortcutDigit})`}
                        className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                          suggestion.isEnterDefault
                            ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:opacity-90'
                            : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface)] hover:bg-[var(--md-secondary-container)] hover:text-[var(--md-on-secondary-container)]'
                        }`}
                      >
                        <SuggestionIcon className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
                        <span>{suggestion.label}</span>
                        {suggestion.isEnterDefault ? (
                          <span className="hidden md:inline-flex items-center opacity-70" aria-hidden="true">
                            <CornerDownLeft className="w-3 h-3" />
                          </span>
                        ) : isAltEnterTarget ? (
                          <span className="hidden md:inline font-mono text-[10px] opacity-65 tabular-nums">
                            {altKeyLabel}↵
                          </span>
                        ) : (
                          <span className="hidden lg:inline font-mono text-[10px] opacity-55 tabular-nums">
                            {altKeyLabel}{suggestion.shortcutDigit}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeElement?.type === 'scene_heading' && (
                <>
                  <span aria-hidden="true" className="lg:hidden h-4 w-px bg-[var(--md-outline-variant)]/70 shrink-0" />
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
                </>
              )}

              {activeElement?.type === 'transition' && (
                <>
                  <span aria-hidden="true" className="lg:hidden h-4 w-px bg-[var(--md-outline-variant)]/70 shrink-0" />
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
                </>
              )}

              {smartSuggestions.items.length > 0 && (
                <>
                  <span aria-hidden="true" className="h-4 w-px bg-[var(--md-outline-variant)]/70 shrink-0" />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)] shrink-0">
                      {smartSuggestions.kind === 'location'
                        ? 'Locations'
                        : smartSuggestions.kind === 'extension'
                        ? 'Ext'
                        : 'Cast'}
                    </span>
                    {smartSuggestions.items.map((suggestion, idx) => (
                      <button
                        key={suggestion}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applySmartSuggestion(suggestion)}
                        className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[var(--md-surface-container)] hover:bg-[var(--md-secondary-container)] hover:text-[var(--md-on-secondary-container)] text-[11px] font-screenplay font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <span>{suggestion}</span>
                        {idx === 0 &&
                          activeElement &&
                          activeElement.text.trim().length > 0 &&
                          smartSuggestions.kind !== 'extension' && (
                            <span className="hidden md:inline font-mono text-[10px] opacity-60">
                              Tab
                            </span>
                          )}
                      </button>
                    ))}
                  </div>
                </>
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
                  title={`Find & Replace (${modKeyLabel}+F)`}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    showFindBar
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Find</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowShortcutsModal(true)}
                  title={`Keyboard shortcuts (${modKeyLabel}+/)`}
                  className="min-h-[34px] px-3 rounded-xl text-xs font-bold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Shortcuts</span>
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
        ) : viewMode === 'title' ? (
          /* Visual Title Page Bottom Bar */
          <div className="px-3 sm:px-5 py-2 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setViewMode('script')}
              className="min-h-[36px] px-3.5 rounded-xl bg-[var(--md-surface-container)] hover:bg-[var(--md-secondary-container)] hover:text-[var(--md-on-secondary-container)] text-xs font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--md-primary)]" />
              <span>Back to Script</span>
            </button>

            <div className="hidden sm:flex items-center gap-2 text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
              <span>Title Page</span>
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
            </div>

            <button
              type="button"
              onClick={onOpenExport}
              className="min-h-[36px] px-4 rounded-xl bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export PDF / FDX</span>
            </button>
          </div>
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

      <KeyboardShortcutsModal
        isOpen={showShortcutsModal}
        initialMode="screenplay"
        onClose={() => setShowShortcutsModal(false)}
      />
    </div>
  );
};
