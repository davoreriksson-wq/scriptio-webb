import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  FileDown,
  FileText,
  Grid3x3,
  HelpCircle,
  Keyboard,
  Layers,
  LayoutGrid,
  Lock,
  Plus,
  Redo2,
  Settings,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  formatDurationMinutes,
  formatRuntime,
  formatTimecode,
  minutesToSeconds,
  secondsToMinutes,
  SHOT_SIZES,
  type GuideOverlay,
  type ShotSize,
  type SketchStroke,
  type Storyboard,
  type StoryboardFrame,
  type StrokeTool,
} from '../types/storyboard';
import type { Screenplay } from '../types/screenplay';
import {
  BRUSH_SIZES,
  CANVAS_TOOLS,
  FrameCanvasEditor,
  GUIDE_OPTIONS,
  INK_SWATCHES,
} from './FrameCanvasEditor';
import { useVisualViewportLock } from '../hooks/useVisualViewport';
import { isMacPlatform } from '../utils/screenplaySuggestions';
import { FrameThumbnail } from './FrameThumbnail';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { ShotInspector } from './ShotInspector';

interface StudioWorkspaceProps {
  board: Storyboard;
  frames: StoryboardFrame[];
  screenplays: Screenplay[];
  activeFrameId: string | null;
  onBackToLibrary: () => void;
  onOpenHelp: () => void;
  onOpenSettings: () => void;
  onOpenExport: () => void;
  onOpenScriptScene: (scriptId: string, sceneId?: string) => void;
  onUpdateBoard: (patch: Partial<Pick<Storyboard, 'title' | 'director' | 'description'>>) => void;
  onSelectFrame: (frameId: string) => void;
  onAddFrame: () => Promise<void>;
  onDuplicateFrame: (frame: StoryboardFrame) => Promise<void>;
  onDeleteFrame: (frameId: string) => Promise<void>;
  onReorderFrame: (frameId: string, direction: 'left' | 'right') => Promise<void>;
  onMoveFrame: (fromIndex: number, toIndex: number) => void;
  onUpdateFrame: (
    frameId: string,
    patch: Partial<
      Pick<
        StoryboardFrame,
        | 'title'
        | 'shotSize'
        | 'cameraAngle'
        | 'cameraMovement'
        | 'lens'
        | 'durationSec'
        | 'actionDescription'
        | 'dialogue'
        | 'audioNotes'
        | 'backgroundColor'
        | 'strokes'
        | 'linkedScriptId'
        | 'linkedSceneId'
        | 'linkedSceneHeading'
      >
    >
  ) => void;
}

type ToolbarMenu = 'tool' | 'ink' | 'view' | null;

export const StudioWorkspace: React.FC<StudioWorkspaceProps> = ({
  board,
  frames,
  screenplays,
  activeFrameId,
  onBackToLibrary,
  onOpenHelp,
  onOpenSettings,
  onOpenExport,
  onOpenScriptScene,
  onUpdateBoard,
  onSelectFrame,
  onAddFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onReorderFrame,
  onMoveFrame,
  onUpdateFrame,
}) => {
  const viewportStyle = useVisualViewportLock();
  const [workspaceView, setWorkspaceView] = useState<'slides' | 'grid'>('slides');
  const [showInspector, setShowInspector] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'shot' | 'stats'>('shot');
  const [showShotDurations, setShowShotDurations] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('scriptio_show_shot_durations');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [showNotesBar, setShowNotesBar] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );
  const [addingFrame, setAddingFrame] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const modKeyLabel = useMemo(() => (isMacPlatform() ? '⌘' : 'Ctrl'), []);

  useEffect(() => {
    try {
      localStorage.setItem('scriptio_show_shot_durations', String(showShotDurations));
    } catch {
      // Ignore storage errors
    }
  }, [showShotDurations]);

  // Slide drag-and-drop & mobile long-press action strip state
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [mobileActionFrameId, setMobileActionFrameId] = useState<string | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);

  // Unified Google Slides-style Drawing Toolbar State
  const [tool, setTool] = useState<StrokeTool>('pen');
  const [color, setColor] = useState<string>('#0F172A');
  const [brushSize, setBrushSize] = useState<number>(4.5);
  const [guide, setGuide] = useState<GuideOverlay>('thirds');
  const [onionSkin, setOnionSkin] = useState<boolean>(false);
  const [redoStack, setRedoStack] = useState<SketchStroke[]>([]);
  const [openMenu, setOpenMenu] = useState<ToolbarMenu>(null);

  const toolbarRef = useRef<HTMLDivElement | null>(null);

  const isReadOnly = board.status === 'completed';
  const activeIndex = Math.max(
    0,
    frames.findIndex((f) => f.id === activeFrameId)
  );
  const activeFrame = frames[activeIndex] || frames[0] || null;
  const previousFrame = activeIndex > 0 ? frames[activeIndex - 1] : undefined;

  const activeToolMeta = CANVAS_TOOLS.find((t) => t.id === tool) || CANVAS_TOOLS[0];
  const ActiveToolIcon = activeToolMeta.icon;

  // Reset redo stack when switching slides
  useEffect(() => {
    setRedoStack([]);
  }, [activeFrame?.id]);

  // Close toolbar popovers on outside click or Escape
  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openMenu]);

  const handleUndo = useCallback(() => {
    if (isReadOnly || !activeFrame || activeFrame.strokes.length === 0) return;
    const removed = activeFrame.strokes[activeFrame.strokes.length - 1];
    setRedoStack((prev) => [...prev, removed]);
    onUpdateFrame(activeFrame.id, { strokes: activeFrame.strokes.slice(0, -1) });
  }, [isReadOnly, activeFrame, onUpdateFrame]);

  const handleRedo = useCallback(() => {
    if (isReadOnly || !activeFrame || redoStack.length === 0) return;
    const restored = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    onUpdateFrame(activeFrame.id, { strokes: [...activeFrame.strokes, restored] });
  }, [isReadOnly, activeFrame, redoStack, onUpdateFrame]);

  const handleClearCanvas = useCallback(() => {
    if (isReadOnly || !activeFrame || activeFrame.strokes.length === 0) return;
    setRedoStack([]);
    onUpdateFrame(activeFrame.id, { strokes: [] });
  }, [isReadOnly, activeFrame, onUpdateFrame]);

  // Keyboard shortcuts for Drawing Tools, Brush Size, Undo/Redo, Shot Navigation & Export
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      // Open Keyboard Shortcuts Reference (Cmd/Ctrl + / or '?' when not typing)
      if ((mod && !e.altKey && (e.key === '/' || e.code === 'Slash')) || (!isTyping && e.key === '?')) {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
        return;
      }

      if (showShortcutsModal) return;

      // Cmd/Ctrl + P or Cmd/Ctrl + Shift + E -> Export PDF
      if (mod && !e.altKey && (key === 'p' || (e.shiftKey && key === 'e'))) {
        e.preventDefault();
        onOpenExport();
        return;
      }

      if (isTyping) return;

      // Undo / Redo stroke
      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (mod || e.altKey) return;

      // Drawing tools (Slides mode, editable board)
      if (!isReadOnly && workspaceView === 'slides') {
        const toolMap: Record<string, StrokeTool> = {
          b: 'pen',
          p: 'pencil',
          m: 'marker',
          h: 'marker',
          e: 'eraser',
          l: 'line',
          r: 'rect',
          a: 'arrow',
        };
        if (toolMap[key]) {
          e.preventDefault();
          setTool(toolMap[key]);
          setOpenMenu(null);
          return;
        }
        if (e.key === '[' || e.key === ']') {
          e.preventDefault();
          const idx = BRUSH_SIZES.findIndex((s) => s.value === brushSize);
          const safeIdx = idx >= 0 ? idx : 1;
          const nextIdx =
            e.key === '['
              ? Math.max(0, safeIdx - 1)
              : Math.min(BRUSH_SIZES.length - 1, safeIdx + 1);
          setBrushSize(BRUSH_SIZES[nextIdx].value);
          return;
        }
      }

      // Workspace & Shot actions
      if (key === 'g') {
        e.preventDefault();
        setWorkspaceView((v) => (v === 'slides' ? 'grid' : 'slides'));
        return;
      }
      if (key === 'i') {
        e.preventDefault();
        setShowInspector((v) => !v);
        return;
      }
      if (key === 'n' && !isReadOnly && !addingFrame) {
        e.preventDefault();
        void (async () => {
          setAddingFrame(true);
          try {
            await onAddFrame();
          } finally {
            setAddingFrame(false);
          }
        })();
        return;
      }
      if (key === 'd' && !isReadOnly && activeFrame) {
        e.preventDefault();
        void onDuplicateFrame(activeFrame);
        return;
      }

      // Shot stepping
      if (workspaceView === 'slides' && frames.length > 1) {
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') {
          if (activeIndex > 0) {
            e.preventDefault();
            onSelectFrame(frames[activeIndex - 1].id);
          }
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') {
          if (activeIndex < frames.length - 1) {
            e.preventDefault();
            onSelectFrame(frames[activeIndex + 1].id);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    workspaceView,
    frames,
    activeIndex,
    activeFrame,
    brushSize,
    isReadOnly,
    addingFrame,
    showShortcutsModal,
    onSelectFrame,
    onAddFrame,
    onDuplicateFrame,
    onOpenExport,
  ]);

  const totalRuntime = frames.reduce((sum, f) => sum + (f.durationSec || 0), 0);
  const timedShotCount = frames.filter((f) => (f.durationSec || 0) > 0).length;
  const avgDurationSec = frames.length > 0 ? totalRuntime / frames.length : 0;

  const shotSizeBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of frames) {
      counts.set(f.shotSize, (counts.get(f.shotSize) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [frames]);

  const linkedSceneCount = useMemo(() => {
    const ids = new Set<string>();
    for (const f of frames) {
      if (f.linkedSceneId) ids.add(f.linkedSceneId);
    }
    return ids.size;
  }, [frames]);

  const startTimes: number[] = [];
  let runningTime = 0;
  for (const frame of frames) {
    startTimes.push(runningTime);
    runningTime += frame.durationSec || 0;
  }

  const linkedScript =
    screenplays.find((s) => s.id === board.linkedScriptId) ||
    screenplays.find((s) => s.linkedBoardId === board.id) ||
    null;

  const handleAdd = async () => {
    if (isReadOnly || addingFrame) return;
    setAddingFrame(true);
    try {
      await onAddFrame();
    } finally {
      setAddingFrame(false);
    }
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearLongPressTimer();
  }, []);

  const handleMobileSlidePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    frameId: string
  ) => {
    if (isReadOnly) return;
    clearLongPressTimer();
    longPressTriggeredRef.current = false;
    pressOriginRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      onSelectFrame(frameId);
      setMobileActionFrameId(frameId);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(15);
        } catch {
          // Ignore unsupported haptics
        }
      }
    }, 380);
  };

  const handleMobileSlidePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pressOriginRef.current) return;
    const dx = Math.abs(e.clientX - pressOriginRef.current.x);
    const dy = Math.abs(e.clientY - pressOriginRef.current.y);
    if (dx > 10 || dy > 10) {
      clearLongPressTimer();
    }
  };

  const handleMobileSlidePointerEnd = () => {
    clearLongPressTimer();
    pressOriginRef.current = null;
  };

  const handleMobileSlideClick = (frameId: string) => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    if (!isReadOnly && frameId === activeFrame?.id) {
      setMobileActionFrameId((curr) => (curr === frameId ? null : frameId));
      return;
    }
    setMobileActionFrameId(null);
    onSelectFrame(frameId);
  };

  const handleDragStart = (e: React.DragEvent, idx: number) => {
    if (isReadOnly) return;
    setDragIndex(idx);
    setDropIndex(idx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  };

  const handleDragOver = (e: React.DragEvent, idx: number) => {
    if (isReadOnly || dragIndex === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropIndex !== idx) {
      setDropIndex(idx);
    }
  };

  const handleDrop = (e: React.DragEvent, idx: number) => {
    if (isReadOnly) return;
    e.preventDefault();
    if (dragIndex !== null && dragIndex !== idx) {
      onMoveFrame(dragIndex, idx);
    }
    setDragIndex(null);
    setDropIndex(null);
  };

  const handleDragEnd = () => {
    setDragIndex(null);
    setDropIndex(null);
  };

  const handleOpenFrameFromGrid = (frameId: string) => {
    onSelectFrame(frameId);
    setWorkspaceView('slides');
  };

  return (
    <div
      style={viewportStyle}
      className="fixed inset-0 h-[100dvh] z-20 flex flex-col bg-[var(--md-surface)] text-[var(--md-on-surface)] overflow-hidden"
    >
      {/* Always-Visible Pinned Top Chrome (Header + Drawing Toolbar) */}
      <div className="shrink-0 z-30 bg-[var(--md-surface)] border-b border-[var(--md-outline-variant)]/50 pt-safe">
      {/* Row 1: Compact Google Slides-style Document Header (matches ScreenplayWorkspace) */}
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
              value={board.title}
              maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
              disabled={isReadOnly}
              onChange={(e) => onUpdateBoard({ title: e.target.value })}
              aria-label="Storyboard title"
              className="w-full max-w-[340px] md:max-w-[440px] xl:max-w-[560px] bg-transparent font-headline text-base sm:text-xl md:text-2xl lg:text-[28px] leading-tight tracking-tight text-[var(--md-on-surface)] focus:outline-none focus:bg-[var(--md-surface-container-low)] rounded-lg px-1.5 -mx-1.5 py-0.5 truncate"
            />
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[var(--md-on-surface-variant)] shrink-0 tabular-nums">
              <span>{frames.length} shots</span>
              {showShotDurations && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatDurationMinutes(totalRuntime)}</span>
                </>
              )}
              <span aria-hidden="true" className="hidden md:inline">
                ·
              </span>
              <span className="hidden md:inline">{board.aspectRatio}</span>
              {isReadOnly && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-bold text-[var(--md-on-surface)]">
                    <Lock className="w-3 h-3" />
                    Locked
                  </span>
                </>
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {linkedScript && (
            <button
              type="button"
              onClick={() => onOpenScriptScene(linkedScript.id)}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] text-xs font-bold hover:opacity-90 transition-opacity shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden md:inline max-w-[130px] truncate">{linkedScript.title}</span>
            </button>
          )}

          {/* Show / Hide Shot Durations (min) toggle */}
          <button
            type="button"
            onClick={() => setShowShotDurations((v) => !v)}
            aria-pressed={showShotDurations}
            aria-label={showShotDurations ? 'Hide shot durations' : 'Show shot durations'}
            title={showShotDurations ? 'Hide shot durations (min)' : 'Show shot durations (min)'}
            className={`min-h-[36px] min-w-[36px] sm:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
              showShotDurations
                ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span className="hidden xl:inline">Time</span>
          </button>

          {/* Slide Sorter Grid View toggle (like Google Slides Grid View) */}
          <button
            type="button"
            onClick={() => setWorkspaceView((v) => (v === 'slides' ? 'grid' : 'slides'))}
            aria-label={workspaceView === 'grid' ? 'Back to slide editor' : 'Grid overview'}
            title={workspaceView === 'grid' ? 'Slide view' : 'Grid view'}
            className={`min-h-[36px] min-w-[36px] sm:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
              workspaceView === 'grid'
                ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span className="hidden lg:inline">Grid</span>
          </button>

          {/* Collapsible Shot Details & Stats Sidebar toggle */}
          {workspaceView === 'slides' && (
            <button
              type="button"
              onClick={() => setShowInspector((v) => !v)}
              aria-label={showInspector ? 'Hide shot details and stats' : 'Show shot details and stats'}
              title="Shot details & stats"
              className={`min-h-[36px] min-w-[36px] sm:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
                showInspector
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden lg:inline">Details</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="Hjälp – Så funkar det"
            title="Så funkar det"
            className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] transition-colors"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            title="Settings"
            className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] transition-colors"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Row 2: Compact Unified Google Slides Pill Toolbar (matches ScreenplayWorkspace) */}
      {workspaceView === 'slides' && activeFrame && (
        <div ref={toolbarRef} className="shrink-0 px-3 sm:px-5 pb-2.5">
          <div className="relative mx-auto max-w-[1200px] rounded-full bg-[var(--md-surface-container)] px-2 sm:px-3 py-1 flex items-center gap-1 sm:gap-1.5">
            {/* Undo / Redo */}
            {!isReadOnly && (
              <>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={activeFrame.strokes.length === 0}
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
              </>
            )}

            {/* Drawing Tool Dropdown (mobile + quick label) & Direct Icon Buttons on md+ */}
            {!isReadOnly && (
              <>
                <div className="relative shrink-0 md:hidden">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === 'tool' ? null : 'tool'))}
                    aria-haspopup="menu"
                    aria-expanded={openMenu === 'tool'}
                    className={`min-h-[34px] px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      openMenu === 'tool'
                        ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                        : 'text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                    }`}
                  >
                    <ActiveToolIcon className="w-3.5 h-3.5 text-[var(--md-primary)]" />
                    <span>{activeToolMeta.label}</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                  </button>

                  {openMenu === 'tool' && (
                    <div
                      role="menu"
                      aria-label="Drawing tools"
                      className="absolute left-0 top-full mt-2 z-40 w-56 rounded-2xl bg-[var(--md-surface-container-high)] shadow-xl py-1.5"
                    >
                      {CANVAS_TOOLS.map((item) => {
                        const Icon = item.icon;
                        const selected = tool === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setTool(item.id);
                              setOpenMenu(null);
                            }}
                            className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                              selected
                                ? 'bg-[var(--md-secondary-container)]/70 text-[var(--md-on-surface)]'
                                : 'text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
                              <div className="min-w-0">
                                <div className="text-xs font-bold leading-tight">{item.label}</div>
                                <div className="text-[10px] text-[var(--md-on-surface-variant)] truncate">
                                  {item.hint}
                                </div>
                              </div>
                            </div>
                            {selected && <Check className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Compact single-click tool icon strip on md+ */}
                <div className="hidden md:flex items-center gap-0.5 shrink-0" role="group" aria-label="Drawing tools">
                  {CANVAS_TOOLS.map((item) => {
                    const Icon = item.icon;
                    const active = tool === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTool(item.id)}
                        aria-label={item.label}
                        title={`${item.label} — ${item.hint}`}
                        className={`min-h-[32px] px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-bold'
                            : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span className="hidden xl:inline">{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <span aria-hidden="true" className="h-5 w-px bg-[var(--md-outline-variant)] shrink-0" />

                {/* Ink Color & Brush Size Popover (like Google Slides Line Color + Weight) */}
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === 'ink' ? null : 'ink'))}
                    aria-haspopup="menu"
                    aria-expanded={openMenu === 'ink'}
                    title="Ink color & stroke weight"
                    className={`min-h-[34px] px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-bold transition-colors ${
                      openMenu === 'ink'
                        ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                        : 'text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full ring-1 ring-black/20 dark:ring-white/30 shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <span className="hidden sm:inline text-[11px] font-normal text-[var(--md-on-surface-variant)]">
                      {BRUSH_SIZES.find((b) => b.value === brushSize)?.label || 'Std'}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                  </button>

                  {openMenu === 'ink' && (
                    <div
                      role="menu"
                      aria-label="Ink color and stroke size"
                      className="absolute left-0 top-full mt-2 z-40 w-60 rounded-2xl bg-[var(--md-surface-container-high)] shadow-xl p-3 space-y-3"
                    >
                      <div className="space-y-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                          Ink Color
                        </div>
                        <div className="flex items-center gap-2">
                          {INK_SWATCHES.map((swatch) => {
                            const selected = color === swatch.hex && tool !== 'eraser';
                            const isLightSwatch = swatch.hex.toUpperCase() === '#F8FAFC';
                            return (
                              <button
                                key={swatch.hex}
                                type="button"
                                title={swatch.label}
                                aria-label={swatch.label}
                                onClick={() => {
                                  setColor(swatch.hex);
                                  if (tool === 'eraser') setTool('pen');
                                }}
                                className={`w-7 h-7 rounded-full flex items-center justify-center shadow-xs transition-transform active:scale-95 ${
                                  selected ? 'scale-110 shadow-md' : 'opacity-85 hover:opacity-100'
                                }`}
                                style={{ backgroundColor: swatch.hex }}
                              >
                                {selected && (
                                  <Check
                                    className={`w-3.5 h-3.5 ${
                                      isLightSwatch ? 'text-[#0F172A]' : 'text-white'
                                    }`}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-[var(--md-outline-variant)]/60">
                        <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                          Stroke Weight
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {BRUSH_SIZES.map((sz) => (
                            <button
                              key={sz.label}
                              type="button"
                              onClick={() => {
                                setBrushSize(sz.value);
                                setOpenMenu(null);
                              }}
                              className={`min-h-[32px] rounded-xl text-xs font-bold transition-colors ${
                                brushSize === sz.value
                                  ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                                  : 'bg-[var(--md-surface-container-low)] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-highest)]'
                              }`}
                            >
                              {sz.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Composition Guides & Onion Skin Popover */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'view' ? null : 'view'))}
                aria-haspopup="menu"
                aria-expanded={openMenu === 'view'}
                title="Composition grid & onion skin"
                className={`min-h-[34px] px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs transition-colors ${
                  openMenu === 'view' || onionSkin
                    ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                    : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                }`}
              >
                <Grid3x3 className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Guides</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </button>

              {openMenu === 'view' && (
                <div
                  role="menu"
                  aria-label="Composition guides"
                  className="absolute right-0 top-full mt-2 z-40 w-52 rounded-2xl bg-[var(--md-surface-container-high)] shadow-xl py-1.5"
                >
                  <div className="px-3.5 py-1 text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                    Composition Grid
                  </div>
                  {GUIDE_OPTIONS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setGuide(g.id);
                        setOpenMenu(null);
                      }}
                      className={`w-full px-3.5 py-2 flex items-center justify-between text-xs text-left transition-colors ${
                        guide === g.id
                          ? 'bg-[var(--md-secondary-container)]/70 font-bold'
                          : 'hover:bg-[var(--md-surface-container-highest)]'
                      }`}
                    >
                      <span>{g.label}</span>
                      {guide === g.id && <Check className="w-3.5 h-3.5 text-[var(--md-primary)]" />}
                    </button>
                  ))}

                  {previousFrame && previousFrame.strokes.length > 0 && (
                    <>
                      <div className="my-1 border-t border-[var(--md-outline-variant)]/60" />
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={onionSkin}
                        onClick={() => setOnionSkin((v) => !v)}
                        className="w-full px-3.5 py-2 flex items-center justify-between text-xs text-left hover:bg-[var(--md-surface-container-highest)]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Layers className="w-3.5 h-3.5 text-[var(--md-primary)]" />
                          <span>Onion Skin</span>
                        </span>
                        {onionSkin && <Check className="w-3.5 h-3.5 text-[var(--md-primary)]" />}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right-aligned subtle Clear Sketch button */}
            {!isReadOnly && (
              <div className="ml-auto flex items-center shrink-0">
                <button
                  type="button"
                  onClick={handleClearCanvas}
                  disabled={activeFrame.strokes.length === 0}
                  aria-label="Clear sketch"
                  title="Clear sketch"
                  className="min-h-[32px] min-w-[32px] rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-30 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      </div>

      {/* Main Body: Slide Sorter Grid View OR Classic Google Slides Split Workspace */}
      {workspaceView === 'grid' ? (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[var(--md-surface-container-low)] px-4 sm:px-6 lg:px-8 py-6 pb-16">
          {frames.length === 0 ? (
            <div className="max-w-md mx-auto mt-16 text-center space-y-3">
              <h2 className="font-headline text-xl">No shots yet</h2>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => void handleAdd()}
                  className="min-h-[44px] px-6 py-2.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold"
                >
                  Add First Shot
                </button>
              )}
            </div>
          ) : (
            <div className="max-w-[1400px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {frames.map((frame, idx) => (
                <article
                  key={frame.id}
                  draggable={!isReadOnly}
                  onDragStart={(e) => handleDragStart(e, idx)}
                  onDragOver={(e) => handleDragOver(e, idx)}
                  onDrop={(e) => handleDrop(e, idx)}
                  onDragEnd={handleDragEnd}
                  className={`rounded-2xl overflow-hidden flex flex-col transition-all ${
                    dragIndex === idx ? 'opacity-50 scale-[0.98]' : ''
                  } ${
                    dropIndex === idx && dragIndex !== null && dragIndex !== idx
                      ? 'bg-[var(--md-primary-container)]/50 shadow-lg scale-[1.01]'
                      : activeFrame?.id === frame.id
                      ? 'bg-[var(--md-secondary-container)]/55 shadow-md'
                      : 'bg-[var(--md-surface-card)] shadow-xs hover:shadow-md'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenFrameFromGrid(frame.id)}
                    className="block w-full text-left p-2.5 bg-[var(--md-surface-container)]/60"
                  >
                    <FrameThumbnail
                      strokes={frame.strokes}
                      backgroundColor={frame.backgroundColor}
                      aspectRatio={board.aspectRatio}
                      className="rounded-lg border border-black/10 dark:border-white/10"
                    />
                  </button>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
                        <span className="font-bold text-[var(--md-primary)]">
                          {idx + 1} · {frame.shotSize} · {frame.lens}
                        </span>
                        {showShotDurations && (
                          <span>
                            {formatDurationMinutes(frame.durationSec)}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenFrameFromGrid(frame.id)}
                        className="block text-left w-full"
                      >
                        <h3 className="font-headline text-sm text-[var(--md-on-surface)] hover:text-[var(--md-primary)] truncate">
                          {frame.title || `Shot ${String(idx + 1).padStart(2, '0')}`}
                        </h3>
                      </button>

                      {frame.actionDescription && (
                        <p className="text-xs text-[var(--md-on-surface-variant)] line-clamp-2 leading-relaxed">
                          {frame.actionDescription}
                        </p>
                      )}
                    </div>

                    {!isReadOnly && (
                      <div className="pt-2 border-t border-[var(--md-outline-variant)]/50 flex items-center justify-between gap-1">
                        <button
                          type="button"
                          aria-label="Duplicate shot"
                          title="Duplicate"
                          onClick={() => void onDuplicateFrame(frame)}
                          className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>

                        {/* Grouped Move & Delete controls (consistent with Screenplay) */}
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label="Move shot earlier"
                            title="Move left"
                            onClick={() => void onReorderFrame(frame.id, 'left')}
                            className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] disabled:opacity-30 hover:bg-[var(--md-surface-container-high)]"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === frames.length - 1}
                            aria-label="Move shot later"
                            title="Move right"
                            onClick={() => void onReorderFrame(frame.id, 'right')}
                            className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] disabled:opacity-30 hover:bg-[var(--md-surface-container-high)]"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={frames.length <= 1}
                            aria-label="Delete shot"
                            title="Delete"
                            onClick={() => void onDeleteFrame(frame.id)}
                            className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] disabled:opacity-30 hover:bg-[var(--md-surface-container-high)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : activeFrame ? (
        <div className="relative flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* LEFT VERTICAL FILMSTRIP (Classic Google Slides slide sidebar on md+) */}
          <aside
            aria-label="Storyboard slides"
            className="hidden md:flex md:flex-col w-[188px] lg:w-[208px] shrink-0 bg-[var(--md-surface)] border-r border-[var(--md-outline-variant)]/60 overflow-y-auto py-3 px-2.5 gap-2.5"
          >
            {frames.map((frame, idx) => {
              const isSelected = frame.id === activeFrame.id;
              const isDragging = dragIndex === idx;
              const isDropTarget = dropIndex === idx && dragIndex !== null && dragIndex !== idx;
              return (
                <div
                  key={frame.id}
                  draggable={!isReadOnly}
                  onDragStart={(e) => handleDragStart(e, idx)}
                  onDragOver={(e) => handleDragOver(e, idx)}
                  onDrop={(e) => handleDrop(e, idx)}
                  onDragEnd={handleDragEnd}
                  className={`group relative flex items-start gap-2 rounded-xl transition-all ${
                    isDragging ? 'opacity-45 scale-[0.97]' : ''
                  } ${
                    isDropTarget
                      ? 'bg-[var(--md-secondary-container)]/60 scale-[1.02]'
                      : ''
                  }`}
                >
                  <span
                    className={`w-4 pt-1 text-right text-[11px] tabular-nums select-none shrink-0 ${
                      isSelected
                        ? 'font-bold text-[var(--md-primary)]'
                        : 'text-[var(--md-on-surface-variant)]'
                    }`}
                  >
                    {idx + 1}
                  </span>

                  <div className="flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectFrame(frame.id)}
                      title={isReadOnly ? undefined : 'Drag to reorder'}
                      className={`block w-full rounded-xl p-1 transition-all text-left ${
                        !isReadOnly ? 'cursor-grab active:cursor-grabbing' : ''
                      } ${
                        isSelected
                          ? 'bg-[var(--md-primary-container)]/75 shadow-sm'
                          : 'hover:bg-[var(--md-surface-container)]'
                      }`}
                    >
                      <FrameThumbnail
                        strokes={frame.strokes}
                        backgroundColor={frame.backgroundColor}
                        aspectRatio={board.aspectRatio}
                        className="rounded-lg border border-black/10 dark:border-white/10"
                      />
                    </button>

                    {/* Grouped Move Up / Move Down / Delete controls (mirrors Screenplay inline controls) */}
                    <div className="mt-1 px-1 flex items-center justify-between gap-1">
                      <span className="text-[10px] text-[var(--md-on-surface-variant)] truncate tabular-nums">
                        {frame.shotSize}
                        {showShotDurations && frame.durationSec > 0
                          ? ` · ${formatDurationMinutes(frame.durationSec)}`
                          : ''}
                      </span>

                      {!isReadOnly && (
                        <div
                          className={`flex items-center gap-0.5 transition-opacity ${
                            isSelected
                              ? 'opacity-100'
                              : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void onReorderFrame(frame.id, 'left')}
                            aria-label="Move shot up"
                            title="Move up"
                            className="w-5 h-5 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-25"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === frames.length - 1}
                            onClick={() => void onReorderFrame(frame.id, 'right')}
                            aria-label="Move shot down"
                            title="Move down"
                            className="w-5 h-5 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-25"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={frames.length <= 1}
                            onClick={() => void onDeleteFrame(frame.id)}
                            aria-label="Delete shot"
                            title="Delete"
                            className="w-5 h-5 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-25"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {!isReadOnly && (
              <button
                type="button"
                disabled={addingFrame}
                onClick={() => void handleAdd()}
                className="ml-6 mt-1 py-2.5 rounded-xl bg-[var(--md-surface-container)] text-xs font-bold text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Shot</span>
              </button>
            )}
          </aside>

          {/* CENTER STAGE: Slide Canvas + Google Slides-style Speaker/Shot Notes */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[var(--md-surface-container-low)]">
            {/* Airy Slide Canvas Stage */}
            <div className="flex-1 min-h-0 flex items-center justify-center p-4 sm:p-6 lg:p-8 overflow-hidden">
              <FrameCanvasEditor
                frameId={activeFrame.id}
                strokes={activeFrame.strokes}
                backgroundColor={activeFrame.backgroundColor}
                aspectRatio={board.aspectRatio}
                previousFrameStrokes={previousFrame?.strokes}
                tool={tool}
                color={color}
                brushSize={brushSize}
                guide={guide}
                onionSkin={onionSkin}
                readOnly={isReadOnly}
                onChangeStrokes={(nextStrokes) => {
                  setRedoStack([]);
                  onUpdateFrame(activeFrame.id, { strokes: nextStrokes });
                }}
              />
            </div>

            {/* Google Slides-style Speaker Notes / Shot Notes Area below the slide */}
            <section className="shrink-0 bg-[var(--md-surface)] border-t border-[var(--md-outline-variant)]/70">
              <div className="border-b border-[var(--md-outline-variant)]/40">
                <div className="px-4 sm:px-6 py-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                    <span className="text-[11px] font-bold text-[var(--md-primary)] tabular-nums shrink-0">
                      Shot {String(activeIndex + 1).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true" className="text-[var(--md-outline)] shrink-0">
                      ·
                    </span>
                    <input
                      type="text"
                      value={activeFrame.title}
                      disabled={isReadOnly}
                      maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
                      onChange={(e) => onUpdateFrame(activeFrame.id, { title: e.target.value })}
                      placeholder="Shot title..."
                      aria-label="Shot title"
                      className="min-w-0 flex-1 sm:flex-none sm:w-[170px] md:w-[210px] bg-transparent text-xs font-bold text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/50 focus:outline-none truncate"
                    />
                    <span aria-hidden="true" className="hidden sm:inline text-[var(--md-outline)] shrink-0">
                      ·
                    </span>
                    <select
                      value={activeFrame.shotSize}
                      disabled={isReadOnly}
                      onChange={(e) =>
                        onUpdateFrame(activeFrame.id, { shotSize: e.target.value as ShotSize })
                      }
                      aria-label="Shot size"
                      className="hidden sm:inline-block bg-transparent text-[11px] font-bold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] focus:outline-none cursor-pointer shrink-0"
                    >
                      {SHOT_SIZES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.value}
                        </option>
                      ))}
                    </select>
                    <span className="hidden md:inline text-[11px] text-[var(--md-on-surface-variant)] tabular-nums shrink-0">
                      {activeFrame.lens}
                    </span>
                    {showShotDurations && (
                      <>
                        <span aria-hidden="true" className="hidden sm:inline text-[var(--md-outline)] shrink-0">
                          ·
                        </span>
                        <label
                          title="Shot duration in minutes"
                          className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--md-surface-container)]/80 hover:bg-[var(--md-surface-container-high)] text-[11px] text-[var(--md-on-surface-variant)] cursor-text shrink-0 transition-colors"
                        >
                          <Clock className="w-3 h-3 text-[var(--md-primary)] shrink-0" />
                          <input
                            type="number"
                            min={0}
                            max={BLUEPRINT_LIMITS.MAX_DURATION_MIN}
                            step={0.5}
                            disabled={isReadOnly}
                            value={activeFrame.durationSec > 0 ? secondsToMinutes(activeFrame.durationSec) : ''}
                            onChange={(e) => {
                              const normalized = e.target.value.replace(',', '.').trim();
                              if (normalized === '') {
                                onUpdateFrame(activeFrame.id, { durationSec: 0 });
                                return;
                              }
                              const parsed = parseFloat(normalized);
                              if (Number.isFinite(parsed)) {
                                onUpdateFrame(activeFrame.id, { durationSec: minutesToSeconds(parsed) });
                              }
                            }}
                            placeholder="0"
                            aria-label="Shot duration in minutes"
                            className="w-10 bg-transparent text-right text-[11px] font-bold text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/45 focus:outline-none tabular-nums"
                          />
                          <span className="text-[10px]">min</span>
                        </label>
                        <span className="hidden lg:inline text-[11px] text-[var(--md-on-surface-variant)] tabular-nums shrink-0">
                          TC {formatTimecode(startTimes[activeIndex] || 0)}
                        </span>
                      </>
                    )}
                    {activeFrame.linkedSceneHeading && (
                      <button
                        type="button"
                        onClick={() =>
                          activeFrame.linkedScriptId &&
                          onOpenScriptScene(activeFrame.linkedScriptId, activeFrame.linkedSceneId)
                        }
                        className="hidden lg:inline-flex items-center gap-1 text-[11px] font-screenplay font-bold text-[var(--md-primary)] hover:underline truncate max-w-[200px]"
                      >
                        <FileText className="w-3 h-3 shrink-0" />
                        <span className="truncate">{activeFrame.linkedSceneHeading}</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowNotesBar((v) => !v)}
                    aria-label={showNotesBar ? 'Collapse notes' : 'Expand notes'}
                    title={showNotesBar ? 'Collapse notes' : 'Expand notes'}
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] shrink-0"
                  >
                    {showNotesBar ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronUp className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Mobile-only duration & timecode sub-row so it never overlaps shot info */}
                {showShotDurations && (
                  <div className="sm:hidden px-4 pb-2 flex items-center gap-2.5">
                    <label
                      title="Shot duration in minutes"
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--md-surface-container)]/85 text-[11px] text-[var(--md-on-surface-variant)] cursor-text shrink-0"
                    >
                      <Clock className="w-3 h-3 text-[var(--md-primary)] shrink-0" />
                      <input
                        type="number"
                        min={0}
                        max={BLUEPRINT_LIMITS.MAX_DURATION_MIN}
                        step={0.5}
                        disabled={isReadOnly}
                        value={activeFrame.durationSec > 0 ? secondsToMinutes(activeFrame.durationSec) : ''}
                        onChange={(e) => {
                          const normalized = e.target.value.replace(',', '.').trim();
                          if (normalized === '') {
                            onUpdateFrame(activeFrame.id, { durationSec: 0 });
                            return;
                          }
                          const parsed = parseFloat(normalized);
                          if (Number.isFinite(parsed)) {
                            onUpdateFrame(activeFrame.id, { durationSec: minutesToSeconds(parsed) });
                          }
                        }}
                        placeholder="0"
                        aria-label="Shot duration in minutes"
                        className="w-11 bg-transparent text-right text-[11px] font-bold text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/45 focus:outline-none tabular-nums"
                      />
                      <span className="text-[10px]">min</span>
                    </label>
                    <span className="text-[10px] text-[var(--md-on-surface-variant)] tabular-nums">
                      {activeFrame.shotSize} · TC {formatTimecode(startTimes[activeIndex] || 0)}
                    </span>
                  </div>
                )}
              </div>

              {showNotesBar && (
                <div className="px-4 sm:px-6 py-2.5 space-y-1.5">
                  <textarea
                    rows={2}
                    value={activeFrame.actionDescription}
                    disabled={isReadOnly}
                    maxLength={BLUEPRINT_LIMITS.ACTION_MAX}
                    onChange={(e) =>
                      onUpdateFrame(activeFrame.id, { actionDescription: e.target.value })
                    }
                    placeholder="Click to add shot notes, blocking, or camera direction..."
                    aria-label="Shot notes"
                    className="w-full bg-transparent resize-none text-xs sm:text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/45 focus:outline-none leading-relaxed"
                  />
                  <p className="text-[11px] text-[var(--md-on-surface-variant)]/80">
                    AI kan göra misstag. Granska viktig information och ange inga känsliga personuppgifter.
                  </p>
                </div>
              )}
            </section>

            {/* MOBILE HORIZONTAL FILMSTRIP with hold-to-activate Move & Delete bar (< md) */}
            <div className="md:hidden shrink-0 bg-[var(--md-surface)] border-t border-[var(--md-outline-variant)]/60">
              {!isReadOnly && mobileActionFrameId && (() => {
                const actionIdx = frames.findIndex((f) => f.id === mobileActionFrameId);
                const actionFrame = actionIdx >= 0 ? frames[actionIdx] : null;
                if (!actionFrame) return null;
                return (
                  <div className="px-3 py-1.5 bg-[var(--md-surface-container)] border-b border-[var(--md-outline-variant)]/60 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[var(--md-on-surface)] tabular-nums">
                      Shot {String(actionIdx + 1).padStart(2, '0')}
                    </span>

                    {/* Grouped Move Left / Move Right / Delete controls (matches Screenplay) */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={actionIdx === 0}
                        onClick={() => void onReorderFrame(actionFrame.id, 'left')}
                        aria-label="Move shot left"
                        title="Move left"
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-30"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={actionIdx === frames.length - 1}
                        onClick={() => void onReorderFrame(actionFrame.id, 'right')}
                        aria-label="Move shot right"
                        title="Move right"
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-30"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={frames.length <= 1}
                        onClick={() => {
                          setMobileActionFrameId(null);
                          void onDeleteFrame(actionFrame.id);
                        }}
                        aria-label="Delete shot"
                        title="Delete"
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileActionFrameId(null)}
                        aria-label="Close slide actions"
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              <div className="px-3 py-2 flex items-center gap-2 overflow-x-auto">
                {frames.map((frame, idx) => {
                  const isSelected = frame.id === activeFrame.id;
                  const isActionTarget = frame.id === mobileActionFrameId;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      draggable={!isReadOnly}
                      onDragStart={(e) => handleDragStart(e, idx)}
                      onDragOver={(e) => handleDragOver(e, idx)}
                      onDrop={(e) => handleDrop(e, idx)}
                      onDragEnd={handleDragEnd}
                      onPointerDown={(e) => handleMobileSlidePointerDown(e, frame.id)}
                      onPointerMove={handleMobileSlidePointerMove}
                      onPointerUp={handleMobileSlidePointerEnd}
                      onPointerCancel={handleMobileSlidePointerEnd}
                      onContextMenu={(e) => e.preventDefault()}
                      onClick={() => handleMobileSlideClick(frame.id)}
                      className={`w-24 shrink-0 rounded-xl p-1 text-left transition-all select-none ${
                        isActionTarget
                          ? 'scale-[1.03] bg-[var(--md-secondary-container)] shadow-md'
                          : isSelected
                          ? 'bg-[var(--md-primary-container)]/75 shadow-sm'
                          : 'bg-[var(--md-surface-container-low)]'
                      }`}
                    >
                      <FrameThumbnail
                        strokes={frame.strokes}
                        backgroundColor={frame.backgroundColor}
                        aspectRatio={board.aspectRatio}
                        className="rounded-md border border-black/10 dark:border-white/10 pointer-events-none"
                      />
                      <div className="mt-0.5 flex items-center justify-between text-[10px] tabular-nums text-[var(--md-on-surface-variant)] px-0.5">
                        <span className="font-bold text-[var(--md-on-surface)]">{idx + 1}</span>
                        <span>{frame.shotSize}</span>
                      </div>
                    </button>
                  );
                })}

                {!isReadOnly && (
                  <button
                    type="button"
                    disabled={addingFrame}
                    onClick={() => void handleAdd()}
                    aria-label="Add shot"
                    className="w-16 h-16 shrink-0 rounded-xl bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-[var(--md-on-surface-variant)] transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Shot</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT COLLAPSIBLE SHOT DETAILS & STATS DRAWER */}
          {showInspector && (
            <>
              <div
                aria-hidden="true"
                onClick={() => setShowInspector(false)}
                className="absolute inset-0 z-20 bg-black/30 md:hidden"
              />
              <aside className="absolute inset-y-0 right-0 z-30 w-full max-w-[340px] md:static md:w-[320px] xl:w-[350px] shrink-0 bg-[var(--md-surface)] border-l border-[var(--md-outline-variant)]/70 flex flex-col overflow-hidden shadow-2xl md:shadow-none">
                {/* Sidebar Header + Shot / Stats Tabs */}
                <div className="shrink-0 px-4 pt-3.5 pb-2.5 space-y-2.5 border-b border-[var(--md-outline-variant)]/60">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                      Storyboard
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowInspector(false)}
                      aria-label="Close sidebar"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Storyboard sidebar sections"
                    className="grid grid-cols-2 p-1 gap-1 rounded-full bg-[var(--md-surface-container)]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inspectorTab === 'shot'}
                      onClick={() => setInspectorTab('shot')}
                      className={`min-h-[32px] px-2 rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] font-bold transition-colors ${
                        inspectorTab === 'shot'
                          ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                          : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                      <span>Shot</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inspectorTab === 'stats'}
                      onClick={() => setInspectorTab('stats')}
                      className={`min-h-[32px] px-2 rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] font-bold transition-colors ${
                        inspectorTab === 'stats'
                          ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                          : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                      }`}
                    >
                      <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                      <span>Stats</span>
                    </button>
                  </div>
                </div>

                {/* Sidebar Body */}
                <div className="flex-1 overflow-y-auto p-4 pb-28">
                  {inspectorTab === 'shot' ? (
                    <ShotInspector
                      frame={activeFrame}
                      shotIndex={activeIndex}
                      readOnly={isReadOnly}
                      screenplays={screenplays}
                      defaultScriptId={linkedScript?.id || ''}
                      onOpenScriptScene={(scriptId, sceneId) => onOpenScriptScene(scriptId, sceneId)}
                      onUpdate={(patch) => onUpdateFrame(activeFrame.id, patch)}
                    />
                  ) : (
                    <div className="space-y-3">
                      {/* Total Duration in Minutes */}
                      <div className="p-3 rounded-2xl bg-[var(--md-surface-container-low)]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                            Total Duration
                          </span>
                          <Clock className="w-3.5 h-3.5 text-[var(--md-primary)]" />
                        </div>
                        <div className="mt-1 font-headline text-xl tabular-nums text-[var(--md-on-surface)]">
                          {formatDurationMinutes(totalRuntime)}
                        </div>
                        <div className="mt-0.5 text-[10px] text-[var(--md-on-surface-variant)] tabular-nums">
                          {timedShotCount} / {frames.length}{' '}
                          {frames.length === 1 ? 'shot' : 'shots'} timed
                          {totalRuntime > 0 ? ` · ${formatRuntime(totalRuntime)}` : ''}
                        </div>
                      </div>

                      {/* Core Storyboard Stats Grid */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-3 rounded-2xl bg-[var(--md-surface-container-low)]">
                          <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                            Avg / Shot
                          </div>
                          <div className="mt-1 font-headline text-lg tabular-nums">
                            {formatDurationMinutes(avgDurationSec)}
                          </div>
                        </div>
                        <div className="p-3 rounded-2xl bg-[var(--md-surface-container-low)]">
                          <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                            Shots
                          </div>
                          <div className="mt-1 font-headline text-lg tabular-nums">
                            {frames.length}
                          </div>
                        </div>
                        <div className="p-3 rounded-2xl bg-[var(--md-surface-container-low)]">
                          <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                            Aspect Ratio
                          </div>
                          <div className="mt-1 font-headline text-lg tabular-nums">
                            {board.aspectRatio}
                          </div>
                        </div>
                        <div className="p-3 rounded-2xl bg-[var(--md-surface-container-low)]">
                          <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                            Linked Scenes
                          </div>
                          <div className="mt-1 font-headline text-lg tabular-nums">
                            {linkedSceneCount}
                          </div>
                        </div>
                      </div>

                      {/* Duration by Shot Breakdown */}
                      <div className="p-3 rounded-2xl bg-[var(--md-surface-container-low)] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                            Duration by Shot
                          </span>
                          <span className="text-[10px] font-bold text-[var(--md-primary)] tabular-nums">
                            {formatDurationMinutes(totalRuntime)}
                          </span>
                        </div>
                        <div className="space-y-1 max-h-56 overflow-y-auto">
                          {frames.map((frame, idx) => {
                            const isCurrent = frame.id === activeFrame.id;
                            return (
                              <button
                                key={frame.id}
                                type="button"
                                onClick={() => onSelectFrame(frame.id)}
                                className={`w-full px-2 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                                  isCurrent
                                    ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                                    : 'hover:bg-[var(--md-surface-container)]'
                                }`}
                              >
                                <span className="text-[11px] truncate">
                                  <span className="font-bold tabular-nums mr-1.5">
                                    {String(idx + 1).padStart(2, '0')}.
                                  </span>
                                  {frame.title || `Shot ${String(idx + 1).padStart(2, '0')}`}
                                </span>
                                <span
                                  className={`text-[10px] tabular-nums shrink-0 ${
                                    frame.durationSec > 0
                                      ? 'font-bold text-[var(--md-primary)]'
                                      : 'text-[var(--md-on-surface-variant)]/60'
                                  }`}
                                >
                                  {frame.durationSec > 0
                                    ? formatDurationMinutes(frame.durationSec)
                                    : '—'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Shot Size Breakdown */}
                      {shotSizeBreakdown.length > 0 && (
                        <div className="p-3 rounded-2xl bg-[var(--md-surface-container-low)] space-y-2">
                          <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                            Shot Sizes
                          </div>
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs tabular-nums">
                            {shotSizeBreakdown.map(([size, count]) => (
                              <div key={size} className="flex items-center justify-between">
                                <span className="text-[var(--md-on-surface-variant)]">{size}</span>
                                <span className="font-bold">{count}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </aside>
            </>
          )}
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center p-6 bg-[var(--md-surface-container-low)]">
          <div className="text-center space-y-3">
            <h2 className="font-headline text-xl">Ready for Shot 01</h2>
            <button
              type="button"
              onClick={() => void handleAdd()}
              className="min-h-[44px] px-6 py-2.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold"
            >
              Add First Shot
            </button>
          </div>
        </div>
      )}

      {/* Docked Responsive Bottom Editing Bar (Mobile & Desktop adapted) */}
      <footer
        aria-label="Storyboard editing actions"
        className="shrink-0 z-20 bg-[var(--md-surface)]/95 backdrop-blur-md border-t border-[var(--md-outline-variant)]/60 pb-safe"
      >
        {workspaceView === 'slides' && activeFrame ? (
          <>
            {/* Mobile Bottom Editing Bar (< md) */}
            <div className="md:hidden px-2.5 py-1.5 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto">
                {!isReadOnly && (
                  <>
                    <button
                      type="button"
                      disabled={addingFrame}
                      onClick={() => void handleAdd()}
                      aria-label="Add new shot"
                      className="min-h-[36px] px-2.5 rounded-xl bg-[var(--md-surface-container)] hover:bg-[var(--md-secondary-container)] text-[11px] font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
                      <span>Shot</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDuplicateFrame(activeFrame)}
                      aria-label="Duplicate shot"
                      title="Duplicate shot"
                      className="min-h-[36px] px-2.5 rounded-xl bg-[var(--md-surface-container-low)] hover:bg-[var(--md-surface-container-high)] text-[11px] font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0" />
                      <span>Copy</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setShowNotesBar((v) => !v)}
                  aria-pressed={showNotesBar}
                  className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                    showNotesBar
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'bg-[var(--md-surface-container-low)] text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {showNotesBar ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>Notes</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (showInspector && inspectorTab === 'stats') {
                      setShowInspector(false);
                    } else {
                      setInspectorTab('stats');
                      setShowInspector(true);
                    }
                  }}
                  aria-pressed={showInspector && inspectorTab === 'stats'}
                  className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                    showInspector && inspectorTab === 'stats'
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'bg-[var(--md-surface-container-low)] text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                  <span>Stats</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenExport}
                aria-label="Export storyboard PDF"
                className="min-h-[36px] px-3 rounded-xl bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <FileDown className="w-3.5 h-3.5 shrink-0" />
                <span>Export</span>
              </button>
            </div>

            {/* Desktop Bottom Editing Bar (md+) */}
            <div className="hidden md:flex items-center justify-between gap-4 px-5 py-2">
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="inline-flex items-center gap-0.5 rounded-xl bg-[var(--md-surface-container-low)] px-1 py-0.5">
                  <button
                    type="button"
                    disabled={activeIndex <= 0}
                    onClick={() => activeIndex > 0 && onSelectFrame(frames[activeIndex - 1].id)}
                    aria-label="Previous shot"
                    title="Previous shot"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-30"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-1.5 text-[11px] font-bold tabular-nums text-[var(--md-on-surface)]">
                    {String(activeIndex + 1).padStart(2, '0')} / {String(frames.length).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    disabled={activeIndex >= frames.length - 1}
                    onClick={() =>
                      activeIndex < frames.length - 1 && onSelectFrame(frames[activeIndex + 1].id)
                    }
                    aria-label="Next shot"
                    title="Next shot"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-30"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {!isReadOnly && (
                  <>
                    <button
                      type="button"
                      disabled={addingFrame}
                      onClick={() => void handleAdd()}
                      className="min-h-[34px] px-3 rounded-xl bg-[var(--md-surface-container)] hover:bg-[var(--md-secondary-container)] hover:text-[var(--md-on-secondary-container)] text-xs font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--md-primary)]" />
                      <span>Add Shot</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDuplicateFrame(activeFrame)}
                      className="min-h-[34px] px-3 rounded-xl text-xs font-bold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicate</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowNotesBar((v) => !v)}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    showNotesBar
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                  }`}
                >
                  {showNotesBar ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" />
                  )}
                  <span>Notes</span>
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[var(--md-on-surface-variant)] tabular-nums truncate">
                <span>{board.aspectRatio}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {frames.length} {frames.length === 1 ? 'shot' : 'shots'}
                </span>
                {showShotDurations && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatDurationMinutes(totalRuntime)}</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowShortcutsModal(true)}
                  title={`Keyboard shortcuts (${modKeyLabel}+/)`}
                  className="min-h-[34px] px-2.5 lg:px-3 rounded-xl text-xs font-bold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Shortcuts</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (showInspector && inspectorTab === 'stats') {
                      setShowInspector(false);
                    } else {
                      setInspectorTab('stats');
                      setShowInspector(true);
                    }
                  }}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    showInspector && inspectorTab === 'stats'
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Stats</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenExport}
                  className="min-h-[34px] px-4 rounded-xl bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Export PDF</span>
                </button>
              </div>
            </div>
          </>
        ) : (
          /* Grid / Empty View Bottom Editing Bar */
          <div className="px-3 sm:px-5 py-2 flex items-center justify-between gap-3">
            {!isReadOnly ? (
              <button
                type="button"
                disabled={addingFrame}
                onClick={() => void handleAdd()}
                className="min-h-[36px] px-3.5 rounded-xl bg-[var(--md-surface-container)] hover:bg-[var(--md-secondary-container)] hover:text-[var(--md-on-secondary-container)] text-xs font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--md-primary)]" />
                <span>Add Shot</span>
              </button>
            ) : (
              <span className="text-xs text-[var(--md-on-surface-variant)]">Read-only</span>
            )}

            <div className="hidden sm:flex items-center gap-2 text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
              <span>{board.aspectRatio}</span>
              <span aria-hidden="true">·</span>
              <span>
                {frames.length} {frames.length === 1 ? 'shot' : 'shots'}
              </span>
              {showShotDurations && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatDurationMinutes(totalRuntime)}</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenExport}
              className="min-h-[36px] px-4 rounded-xl bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
          </div>
        )}
      </footer>

      <KeyboardShortcutsModal
        isOpen={showShortcutsModal}
        initialMode="storyboard"
        onClose={() => setShowShortcutsModal(false)}
      />
    </div>
  );
};
