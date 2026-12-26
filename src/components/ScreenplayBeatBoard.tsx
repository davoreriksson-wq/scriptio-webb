import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clapperboard,
  Clock,
  FileText,
  GripVertical,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  SCREENPLAY_LIMITS,
  type ScreenplaySceneGroup,
} from '../types/screenplay';
import type { Storyboard, StoryboardFrame } from '../types/storyboard';

interface ScreenplayBeatBoardProps {
  sceneGroups: ScreenplaySceneGroup[];
  activeGroupIndex: number;
  linkedShotsByScene: Record<string, { board: Storyboard; frame: StoryboardFrame }[]>;
  showSceneDurations: boolean;
  onOpenSceneInScript: (sceneId: string) => void;
  onUpdateSceneHeading: (elementId: string, text: string) => void;
  onUpdateSceneSynopsis: (elementId: string, synopsis: string) => void;
  onUpdateSceneDuration: (elementId: string, rawMinutes: string) => void;
  onMoveScene: (fromGroupIdx: number, toGroupIdx: number) => void;
  onDeleteScene: (groupIdx: number) => void;
  onAddScene: () => void;
}

export const ScreenplayBeatBoard: React.FC<ScreenplayBeatBoardProps> = ({
  sceneGroups,
  activeGroupIndex,
  linkedShotsByScene,
  showSceneDurations,
  onOpenSceneInScript,
  onUpdateSceneHeading,
  onUpdateSceneSynopsis,
  onUpdateSceneDuration,
  onMoveScene,
  onDeleteScene,
  onAddScene,
}) => {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);

  const handleDragStart = (e: React.DragEvent, idx: number) => {
    setDragIdx(idx);
    setDropIdx(idx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  };

  const handleDragOver = (e: React.DragEvent, idx: number) => {
    if (dragIdx === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropIdx !== idx) setDropIdx(idx);
  };

  const handleDrop = (e: React.DragEvent, idx: number) => {
    e.preventDefault();
    if (dragIdx !== null && dragIdx !== idx) {
      onMoveScene(dragIdx, idx);
    }
    setDragIdx(null);
    setDropIdx(null);
  };

  const handleDragEnd = () => {
    setDragIdx(null);
    setDropIdx(null);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--md-surface)]">
      <div className="mx-auto w-full max-w-[1220px] px-4 sm:px-6 pt-5 sm:pt-7 pb-36 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-lg text-[var(--md-on-surface)]">
              Beat Board
            </h2>
            <p className="text-xs text-[var(--md-on-surface-variant)]">
              Reorder scenes, write beat summaries, and jump straight into any scene.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddScene}
            className="min-h-[38px] px-4 py-2 rounded-full bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-xs font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Scene Card</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {sceneGroups.map((group, groupIdx) => {
            const headingEl = group.headingElement;
            const isActive = groupIdx === activeGroupIndex;
            const isDragging = dragIdx === groupIdx;
            const isDropTarget = dropIdx === groupIdx && dragIdx !== null && dragIdx !== groupIdx;
            const linkedShots = headingEl ? linkedShotsByScene[headingEl.id] || [] : [];

            const bodyPreview = group.items
              .filter((item) => item.element.type !== 'scene_heading' && item.element.text.trim())
              .slice(0, 3)
              .map((item) => item.element.text.trim())
              .join(' ');

            return (
              <article
                key={group.id}
                draggable
                onDragStart={(e) => handleDragStart(e, groupIdx)}
                onDragOver={(e) => handleDragOver(e, groupIdx)}
                onDrop={(e) => handleDrop(e, groupIdx)}
                onDragEnd={handleDragEnd}
                className={`rounded-[24px] p-4 sm:p-5 flex flex-col justify-between gap-3 transition-all ${
                  isDragging ? 'opacity-45 scale-[0.98]' : ''
                } ${
                  isDropTarget
                    ? 'bg-[var(--md-secondary-container)]/60 shadow-md'
                    : isActive
                    ? 'bg-[var(--md-surface-card)] shadow-sm'
                    : 'bg-[var(--md-surface-container-low)] hover:bg-[var(--md-surface-card)]'
                }`}
              >
                <div className="space-y-2.5">
                  {/* Card Top Bar */}
                  <div className="flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <GripVertical className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] opacity-55 shrink-0" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--md-primary)] tabular-nums">
                        {group.sceneNumber !== null ? `Scene ${group.sceneNumber}` : 'Opening'}
                      </span>
                      <span aria-hidden="true" className="text-[var(--md-outline)]">
                        ·
                      </span>
                      <span className="text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
                        p. {group.pageNumber}
                      </span>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={groupIdx === 0}
                        onClick={() => onMoveScene(groupIdx, groupIdx - 1)}
                        aria-label="Move scene earlier"
                        title="Move earlier"
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-25 transition-colors"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={groupIdx === sceneGroups.length - 1}
                        onClick={() => onMoveScene(groupIdx, groupIdx + 1)}
                        aria-label="Move scene later"
                        title="Move later"
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] disabled:opacity-25 transition-colors"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteScene(groupIdx)}
                        aria-label="Delete scene"
                        title="Delete scene"
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Editable Scene Heading */}
                  {headingEl ? (
                    <input
                      type="text"
                      value={headingEl.text}
                      maxLength={200}
                      onChange={(e) => onUpdateSceneHeading(headingEl.id, e.target.value)}
                      placeholder="INT. LOCATION - DAY"
                      aria-label={`Scene ${group.sceneNumber ?? ''} heading`}
                      className="w-full bg-transparent font-screenplay text-xs sm:text-sm font-bold uppercase text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/40 focus:outline-none focus:bg-[var(--md-surface-container)] rounded-lg px-1.5 -mx-1.5 py-1"
                    />
                  ) : (
                    <div className="font-screenplay text-xs font-bold uppercase text-[var(--md-on-surface-variant)]">
                      OPENING
                    </div>
                  )}

                  {/* Editable Beat / Synopsis Note */}
                  {headingEl && (
                    <textarea
                      rows={3}
                      value={headingEl.synopsis || ''}
                      maxLength={SCREENPLAY_LIMITS.SYNOPSIS_MAX}
                      onChange={(e) => onUpdateSceneSynopsis(headingEl.id, e.target.value)}
                      placeholder="Beat summary or scene objective..."
                      aria-label={`Scene ${group.sceneNumber ?? ''} beat summary`}
                      className="w-full rounded-xl bg-[var(--md-surface-container)]/75 px-3 py-2 text-xs leading-relaxed text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/50 resize-none focus:outline-none focus:bg-[var(--md-surface-container)]"
                    />
                  )}

                  {/* Quiet script snippet preview */}
                  {bodyPreview && (
                    <p className="font-screenplay text-[11px] leading-relaxed text-[var(--md-on-surface-variant)] line-clamp-3">
                      {bodyPreview}
                    </p>
                  )}
                </div>

                {/* Card Footer */}
                <div className="pt-2.5 border-t border-[var(--md-outline-variant)]/50 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
                    <span>
                      {Math.max(0, group.items.length - (headingEl ? 1 : 0))}{' '}
                      {group.items.length - (headingEl ? 1 : 0) === 1 ? 'block' : 'blocks'}
                    </span>
                    {showSceneDurations && headingEl && (
                      <label
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--md-surface-container)] text-[11px] text-[var(--md-on-surface)] shrink-0"
                      >
                        <Clock className="w-3 h-3 text-[var(--md-primary)] shrink-0" />
                        <input
                          type="number"
                          min={0}
                          max={SCREENPLAY_LIMITS.MAX_SCENE_DURATION_MIN}
                          step={0.5}
                          value={headingEl.durationMin ?? ''}
                          onChange={(e) => onUpdateSceneDuration(headingEl.id, e.target.value)}
                          placeholder="0"
                          aria-label={`Scene ${group.sceneNumber ?? ''} duration in minutes`}
                          className="w-10 bg-transparent text-right text-[11px] font-bold text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/45 focus:outline-none tabular-nums"
                        />
                        <span className="text-[10px] text-[var(--md-on-surface-variant)]">min</span>
                      </label>
                    )}
                    {linkedShots.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-[var(--md-primary)] font-bold">
                        <Clapperboard className="w-3 h-3" />
                        {linkedShots.length}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenSceneInScript(group.id)}
                    className="min-h-[32px] px-3 rounded-full bg-[var(--md-surface-container)] hover:bg-[var(--md-secondary-container)] hover:text-[var(--md-on-secondary-container)] text-[11px] font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    <FileText className="w-3 h-3" />
                    <span>Edit Scene</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
