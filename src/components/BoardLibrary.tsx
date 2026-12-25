import React, { useMemo, useState } from 'react';
import {
  Clapperboard,
  Copy,
  FileText,
  LayoutGrid,
  Link2,
  List,
  Lock,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Screenplay } from '../types/screenplay';
import type { Storyboard, StoryboardFrame } from '../types/storyboard';
import { FrameThumbnail } from './FrameThumbnail';

interface BoardLibraryProps {
  boards: Storyboard[];
  scripts: Screenplay[];
  filter: 'all' | 'scripts' | 'boards';
  onResetFilter: () => void;
  previewFrames: Record<string, StoryboardFrame | undefined>;
  linkedShotCountByScript: Record<string, number>;
  onOpenBoard: (board: Storyboard) => void;
  onOpenScript: (script: Screenplay) => void;
  onOpenCreateBoardModal: () => void;
  onOpenCreateScriptModal: () => void;
  onDuplicateScript: (script: Screenplay) => void;
  onDeleteBoard: (board: Storyboard) => Promise<void>;
  onDeleteScript: (script: Screenplay) => Promise<void>;
}

type LibraryItem =
  | { kind: 'script'; updatedAtMs: number; script: Screenplay }
  | { kind: 'board'; updatedAtMs: number; board: Storyboard };

function formatRelativeDate(ms: number): string {
  const diff = Date.now() - ms;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const BoardLibrary: React.FC<BoardLibraryProps> = ({
  boards,
  scripts,
  filter,
  onResetFilter,
  previewFrames,
  linkedShotCountByScript,
  onOpenBoard,
  onOpenScript,
  onOpenCreateBoardModal,
  onOpenCreateScriptModal,
  onDuplicateScript,
  onDeleteBoard,
  onDeleteScript,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      return window.localStorage.getItem('filmslate_library_view_mode') === 'list'
        ? 'list'
        : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const handleSetViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    try {
      window.localStorage.setItem('filmslate_library_view_mode', mode);
    } catch {
      // Ignore storage quota / privacy errors
    }
  };

  const boardById = useMemo(() => {
    const map: Record<string, Storyboard> = {};
    boards.forEach((b) => {
      map[b.id] = b;
    });
    return map;
  }, [boards]);

  const scriptById = useMemo(() => {
    const map: Record<string, Screenplay> = {};
    scripts.forEach((s) => {
      map[s.id] = s;
    });
    return map;
  }, [scripts]);

  const items: LibraryItem[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: LibraryItem[] = [];
    if (filter === 'all' || filter === 'scripts') {
      scripts.forEach((script) => {
        if (
          !q ||
          script.title.toLowerCase().includes(q) ||
          script.author.toLowerCase().includes(q) ||
          script.logline.toLowerCase().includes(q)
        ) {
          list.push({ kind: 'script', updatedAtMs: script.updatedAtMs, script });
        }
      });
    }
    if (filter === 'all' || filter === 'boards') {
      boards.forEach((board) => {
        if (
          !q ||
          board.title.toLowerCase().includes(q) ||
          board.director.toLowerCase().includes(q) ||
          board.description.toLowerCase().includes(q)
        ) {
          list.push({ kind: 'board', updatedAtMs: board.updatedAtMs, board });
        }
      });
    }
    list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return list;
  }, [boards, scripts, filter, searchQuery]);

  const handleConfirmDeleteBoard = async (board: Storyboard) => {
    const key = `board:${board.id}`;
    setDeletingKey(key);
    try {
      await onDeleteBoard(board);
    } finally {
      setDeletingKey(null);
      setConfirmDeleteKey(null);
    }
  };

  const handleConfirmDeleteScript = async (script: Screenplay) => {
    const key = `script:${script.id}`;
    setDeletingKey(key);
    try {
      await onDeleteScript(script);
    } finally {
      setDeletingKey(null);
      setConfirmDeleteKey(null);
    }
  };

  // Truly blank start page — creation happens via the (+) button
  if (boards.length === 0 && scripts.length === 0) {
    return <div className="min-h-[calc(100vh-56px)]" />;
  }

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-28 space-y-5">
      {/* Minimal Count, Search & View Mode Switch */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--md-on-surface-variant)] tabular-nums">
          <span>
            {scripts.length} {scripts.length === 1 ? 'screenplay' : 'screenplays'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {boards.length} {boards.length === 1 ? 'storyboard' : 'storyboards'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end min-w-[200px]">
          <div className="relative flex-1 sm:w-56 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects..."
              aria-label="Search projects"
              className="w-full min-h-[38px] pl-8 pr-7 py-1.5 rounded-full bg-[var(--md-surface-container)] text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/65 focus:outline-none focus:bg-[var(--md-surface-container-high)] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div
            className="inline-flex items-center p-1 gap-0.5 rounded-full bg-[var(--md-surface-container)] shrink-0"
            role="group"
            aria-label="View layout"
          >
            <button
              type="button"
              onClick={() => handleSetViewMode('list')}
              aria-pressed={viewMode === 'list'}
              aria-label="List view"
              title="List view"
              className={`min-h-[34px] min-w-[38px] px-2.5 rounded-full inline-flex items-center justify-center transition-colors ${
                viewMode === 'list'
                  ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                  : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              aria-label="Grid view"
              title="Preview grid"
              className={`min-h-[34px] min-w-[38px] px-2.5 rounded-full inline-flex items-center justify-center transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                  : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Unified Screenplay & Storyboard Grid / List */}
      {items.length === 0 ? (
        <div className="py-16 text-center space-y-4">
          <p className="text-sm text-[var(--md-on-surface-variant)]">
            {searchQuery.trim()
              ? `No projects matching "${searchQuery.trim()}".`
              : filter === 'scripts'
              ? 'No screenplays yet.'
              : 'No storyboards yet.'}
          </p>
          <div className="flex items-center justify-center gap-2.5">
            {searchQuery.trim() ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--md-surface-container)] text-xs font-bold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] transition-colors"
              >
                Clear search
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={filter === 'scripts' ? onOpenCreateScriptModal : onOpenCreateBoardModal}
                  className="min-h-[44px] px-6 py-2.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold"
                >
                  {filter === 'scripts' ? 'New Screenplay' : 'New Storyboard'}
                </button>
                <button
                  type="button"
                  onClick={onResetFilter}
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--md-surface-container)] text-xs font-bold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] transition-colors"
                >
                  Show all
                </button>
              </>
            )}
          </div>
        </div>
      ) : viewMode === 'list' ? (
        <div className="rounded-[20px] bg-[var(--md-surface-container-low)] overflow-hidden">
          <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_130px_170px_110px_88px] items-center gap-4 px-5 py-2.5 border-b border-[var(--md-outline-variant)] text-[11px] font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)]">
            <span>Name</span>
            <span>Type</span>
            <span>Details</span>
            <span>Modified</span>
            <span className="sr-only">Actions</span>
          </div>

          <div className="divide-y divide-[var(--md-outline-variant)]/60">
            {items.map((item) => {
              if (item.kind === 'script') {
                const { script } = item;
                const deleteKey = `script:${script.id}`;
                const isConfirming = confirmDeleteKey === deleteKey;
                const linkedBoard = script.linkedBoardId ? boardById[script.linkedBoardId] : null;
                const linkedShotCount = linkedShotCountByScript[script.id] || 0;

                return (
                  <div
                    key={deleteKey}
                    className="group px-4 sm:px-5 py-3 flex items-center justify-between gap-3 md:grid md:grid-cols-[minmax(0,1fr)_130px_170px_110px_88px] md:gap-4 hover:bg-[var(--md-surface-container)] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenScript(script)}
                      className="min-w-0 flex-1 flex items-center gap-3 text-left focus-visible:outline-none rounded-lg"
                    >
                      <div className="w-9 h-9 rounded-xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium text-sm text-[var(--md-on-surface)] group-hover:text-[var(--md-primary)] truncate transition-colors">
                            {script.title}
                          </span>
                          {(linkedBoard || linkedShotCount > 0) && (
                            <Link2
                              className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0"
                              aria-label="Linked to storyboard"
                            />
                          )}
                        </div>
                        <div className="md:hidden text-[11px] text-[var(--md-on-surface-variant)] truncate tabular-nums">
                          Screenplay · {script.sceneCount}{' '}
                          {script.sceneCount === 1 ? 'scene' : 'scenes'} ·{' '}
                          {formatRelativeDate(script.updatedAtMs)}
                        </div>
                      </div>
                    </button>

                    <span className="hidden md:inline text-xs text-[var(--md-on-surface-variant)]">
                      Screenplay
                    </span>
                    <span className="hidden md:inline text-xs text-[var(--md-on-surface-variant)] tabular-nums truncate">
                      {script.sceneCount} {script.sceneCount === 1 ? 'scene' : 'scenes'} ·{' '}
                      {script.pageCount} {script.pageCount === 1 ? 'p.' : 'pp.'}
                    </span>
                    <span className="hidden md:inline text-xs text-[var(--md-on-surface-variant)] tabular-nums">
                      {formatRelativeDate(script.updatedAtMs)}
                    </span>

                    <div className="flex items-center justify-end gap-1 shrink-0">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingKey === deleteKey}
                            onClick={() => void handleConfirmDeleteScript(script)}
                            className="min-h-[32px] px-2.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[11px] font-bold"
                          >
                            {deletingKey === deleteKey ? '...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="min-h-[32px] px-2 rounded-full text-[11px] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            aria-label={`Duplicate ${script.title}`}
                            title="Make a copy (new draft)"
                            onClick={() => onDuplicateScript(script)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] transition-colors"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${script.title}`}
                            onClick={() => setConfirmDeleteKey(deleteKey)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              }

              const { board } = item;
              const deleteKey = `board:${board.id}`;
              const isConfirming = confirmDeleteKey === deleteKey;
              const linkedScript =
                (board.linkedScriptId ? scriptById[board.linkedScriptId] : null) ||
                scripts.find((s) => s.linkedBoardId === board.id) ||
                null;

              return (
                <div
                  key={deleteKey}
                  className="group px-4 sm:px-5 py-3 flex items-center justify-between gap-3 md:grid md:grid-cols-[minmax(0,1fr)_130px_170px_110px_88px] md:gap-4 hover:bg-[var(--md-surface-container)] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenBoard(board)}
                    className="min-w-0 flex-1 flex items-center gap-3 text-left focus-visible:outline-none rounded-lg"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] flex items-center justify-center shrink-0">
                      <Clapperboard className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-sm text-[var(--md-on-surface)] group-hover:text-[var(--md-primary)] truncate transition-colors">
                          {board.title}
                        </span>
                        {linkedScript && (
                          <Link2
                            className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0"
                            aria-label="Linked to screenplay"
                          />
                        )}
                        {board.status === 'completed' && (
                          <Lock
                            className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0"
                            aria-label="Locked"
                          />
                        )}
                      </div>
                      <div className="md:hidden text-[11px] text-[var(--md-on-surface-variant)] truncate tabular-nums">
                        Storyboard · {board.frameCount}{' '}
                        {board.frameCount === 1 ? 'shot' : 'shots'} ·{' '}
                        {formatRelativeDate(board.updatedAtMs)}
                      </div>
                    </div>
                  </button>

                  <span className="hidden md:inline text-xs text-[var(--md-on-surface-variant)]">
                    Storyboard
                  </span>
                  <span className="hidden md:inline text-xs text-[var(--md-on-surface-variant)] tabular-nums truncate">
                    {board.frameCount} {board.frameCount === 1 ? 'shot' : 'shots'} ·{' '}
                    {board.aspectRatio}
                  </span>
                  <span className="hidden md:inline text-xs text-[var(--md-on-surface-variant)] tabular-nums">
                    {formatRelativeDate(board.updatedAtMs)}
                  </span>

                  <div className="flex items-center justify-end gap-1 shrink-0">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={deletingKey === deleteKey}
                          onClick={() => void handleConfirmDeleteBoard(board)}
                          className="min-h-[32px] px-2.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[11px] font-bold"
                        >
                          {deletingKey === deleteKey ? '...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="min-h-[32px] px-2 rounded-full text-[11px] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete ${board.title}`}
                        onClick={() => setConfirmDeleteKey(deleteKey)}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {items.map((item) => {
            if (item.kind === 'script') {
              const { script } = item;
              const deleteKey = `script:${script.id}`;
              const isConfirming = confirmDeleteKey === deleteKey;
              const linkedBoard = script.linkedBoardId ? boardById[script.linkedBoardId] : null;
              const linkedShotCount = linkedShotCountByScript[script.id] || 0;
              const previewLines = script.elements
                .flatMap((el) =>
                  el.text
                    .split('\n')
                    .map((line) => ({ id: el.id, type: el.type, text: line.trim() }))
                )
                .filter((line) => line.text.length > 0)
                .slice(0, 4);

              return (
                <article
                  key={deleteKey}
                  className="m3-elevated-card group rounded-[24px] overflow-hidden flex flex-col transition-all hover:shadow-md"
                >
                  {/* Courier Screenplay Paper Preview */}
                  <button
                    type="button"
                    onClick={() => onOpenScript(script)}
                    className="block w-full text-left focus-visible:outline-none"
                  >
                    <div className="relative bg-[var(--md-surface-container)] p-3.5">
                      <div className="aspect-video rounded-2xl bg-[var(--md-surface-card)] p-4 flex flex-col justify-between overflow-hidden">
                        <div className="font-screenplay text-[11px] leading-relaxed space-y-1.5 text-[var(--md-on-surface)] overflow-hidden">
                          {previewLines.length > 0 ? (
                            previewLines.map((el, lineIdx) => (
                              <div
                                key={`${el.id}_${lineIdx}`}
                                className={`truncate ${
                                  el.type === 'scene_heading' || el.type === 'shot'
                                    ? 'font-bold uppercase'
                                    : el.type === 'character'
                                    ? 'pl-[28%] uppercase'
                                    : el.type === 'dialogue'
                                    ? 'pl-[14%] pr-[14%]'
                                    : ''
                                }`}
                              >
                                {el.text}
                              </div>
                            ))
                          ) : (
                            <div className="text-[var(--md-on-surface-variant)]/60">
                              INT. LOCATION - DAY
                            </div>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-screenplay text-[var(--md-on-surface-variant)] pt-2 border-t border-[var(--md-outline-variant)]/40">
                          <span>{script.draftLabel || 'First Draft'}</span>
                          <span className="tabular-nums">
                            {script.pageCount} {script.pageCount === 1 ? 'p.' : 'pp.'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>

                  {/* Card Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--md-on-surface-variant)]">
                        <span className="inline-flex items-center gap-1 font-bold text-[var(--md-primary)]">
                          <FileText className="w-3.5 h-3.5" />
                          Screenplay
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {script.sceneCount} {script.sceneCount === 1 ? 'scene' : 'scenes'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenScript(script)}
                        className="block text-left w-full"
                      >
                        <h2 className="font-headline text-xl text-[var(--md-on-surface)] group-hover:text-[var(--md-primary)] transition-colors">
                          {script.title}
                        </h2>
                      </button>

                      {script.logline && (
                        <p className="text-xs text-[var(--md-on-surface-variant)] line-clamp-2 leading-relaxed">
                          {script.logline}
                        </p>
                      )}

                      {(linkedBoard || linkedShotCount > 0) && (
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--md-primary)] pt-0.5">
                          <Link2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {linkedBoard ? linkedBoard.title : 'Storyboard'}
                            {linkedShotCount > 0
                              ? ` · ${linkedShotCount} linked ${
                                  linkedShotCount === 1 ? 'shot' : 'shots'
                                }`
                              : ''}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[var(--md-outline-variant)]/70 flex items-center justify-between gap-2">
                      <div className="text-[11px] text-[var(--md-on-surface-variant)] flex items-center gap-2 min-w-0">
                        <span className="truncate">{script.author || 'Writer'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">{formatRelativeDate(script.updatedAtMs)}</span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={deletingKey === deleteKey}
                              onClick={() => void handleConfirmDeleteScript(script)}
                              className="min-h-[36px] px-3 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold"
                            >
                              {deletingKey === deleteKey ? '...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="min-h-[36px] px-2.5 rounded-full text-xs text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              aria-label={`Duplicate ${script.title}`}
                              title="Make a copy (new draft)"
                              onClick={() => onDuplicateScript(script)}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] transition-colors"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${script.title}`}
                              onClick={() => setConfirmDeleteKey(deleteKey)}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            }

            const { board } = item;
            const deleteKey = `board:${board.id}`;
            const preview = previewFrames[board.id];
            const isConfirming = confirmDeleteKey === deleteKey;
            const linkedScript =
              (board.linkedScriptId ? scriptById[board.linkedScriptId] : null) ||
              scripts.find((s) => s.linkedBoardId === board.id) ||
              null;

            return (
              <article
                key={deleteKey}
                className="m3-elevated-card group rounded-[24px] overflow-hidden flex flex-col transition-all hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => onOpenBoard(board)}
                  className="block w-full text-left focus-visible:outline-none"
                >
                  <div className="relative bg-[var(--md-surface-container)] p-3.5">
                    {preview ? (
                      <FrameThumbnail
                        strokes={preview.strokes}
                        backgroundColor={preview.backgroundColor}
                        aspectRatio={board.aspectRatio}
                        className="rounded-2xl"
                      />
                    ) : (
                      <div className="aspect-video rounded-2xl bg-[var(--md-surface-card)]/70 flex items-center justify-center text-xs text-[var(--md-on-surface-variant)]">
                        Open to sketch frames
                      </div>
                    )}
                  </div>
                </button>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--md-on-surface-variant)]">
                      <span className="inline-flex items-center gap-1 font-bold text-[var(--md-on-surface)]">
                        <Clapperboard className="w-3.5 h-3.5 text-[var(--md-primary)]" />
                        Storyboard
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{board.frameCount} shots</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{board.aspectRatio}</span>
                      {board.status === 'completed' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-bold text-[var(--md-on-surface)]">
                            <Lock className="w-3 h-3" />
                            Locked
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenBoard(board)}
                      className="block text-left w-full"
                    >
                      <h2 className="font-headline text-xl text-[var(--md-on-surface)] group-hover:text-[var(--md-primary)] transition-colors">
                        {board.title}
                      </h2>
                    </button>

                    {board.description && (
                      <p className="text-xs text-[var(--md-on-surface-variant)] line-clamp-2 leading-relaxed">
                        {board.description}
                      </p>
                    )}

                    {linkedScript && (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--md-primary)] pt-0.5">
                        <Link2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Script: {linkedScript.title}</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[var(--md-outline-variant)]/70 flex items-center justify-between gap-2">
                    <div className="text-[11px] text-[var(--md-on-surface-variant)] flex items-center gap-2 min-w-0">
                      <span className="truncate">{board.director || 'Studio'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">{formatRelativeDate(board.updatedAtMs)}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingKey === deleteKey}
                            onClick={() => void handleConfirmDeleteBoard(board)}
                            className="min-h-[36px] px-3 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold"
                          >
                            {deletingKey === deleteKey ? '...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="min-h-[36px] px-2.5 rounded-full text-xs text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${board.title}`}
                          onClick={() => setConfirmDeleteKey(deleteKey)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
