import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clapperboard,
  ExternalLink,
  FileDown,
  Ruler,
} from 'lucide-react';
import {
  formatMinutes,
  SCREENPLAY_LIMITS,
  type Screenplay,
  type ScreenplayStats,
} from '../types/screenplay';
import type { Storyboard } from '../types/storyboard';

interface ScreenplayTitlePageProps {
  script: Screenplay;
  stats: ScreenplayStats;
  boards: Storyboard[];
  showSceneDurations: boolean;
  onUpdateScript: (
    patch: Partial<
      Pick<
        Screenplay,
        'title' | 'author' | 'logline' | 'draftLabel' | 'contact' | 'linkedBoardId'
      >
    >
  ) => void;
  onBackToScript: () => void;
  onOpenExport: () => void;
  onOpenBoard: (boardId: string) => void;
}

const DRAFT_PRESETS = ['First Draft', 'Second Draft', 'Revised Draft', 'Shooting Script'];

function formatTodayLabel(): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export const ScreenplayTitlePage: React.FC<ScreenplayTitlePageProps> = ({
  script,
  stats,
  boards,
  showSceneDurations,
  onUpdateScript,
  onBackToScript,
  onOpenExport,
  onOpenBoard,
}) => {
  const [paperSize, setPaperSize] = useState<'letter' | 'a4'>('letter');
  const [showGuides, setShowGuides] = useState<boolean>(false);

  const titleTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const contactTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const linkedBoard = boards.find((b) => b.id === script.linkedBoardId) || null;

  // Auto-size title and contact textareas on the paper sheet
  useEffect(() => {
    const titleEl = titleTextareaRef.current;
    if (titleEl) {
      titleEl.style.height = 'auto';
      titleEl.style.height = `${titleEl.scrollHeight}px`;
    }
  }, [script.title, paperSize]);

  useEffect(() => {
    const contactEl = contactTextareaRef.current;
    if (contactEl) {
      contactEl.style.height = 'auto';
      contactEl.style.height = `${contactEl.scrollHeight}px`;
    }
  }, [script.contact, paperSize]);

  const handleTitleChange = (raw: string) => {
    const singleLineNormalized = raw.replace(/\r?\n/g, ' ').slice(0, SCREENPLAY_LIMITS.TITLE_MAX);
    onUpdateScript({ title: singleLineNormalized });
  };

  const handleAppendTodayToDraft = () => {
    const today = formatTodayLabel();
    const current = script.draftLabel.trim();
    const base = current.split('·')[0]?.trim() || 'Draft';
    const next = `${base} · ${today}`.slice(0, SCREENPLAY_LIMITS.DRAFT_LABEL_MAX);
    onUpdateScript({ draftLabel: next });
  };

  return (
    <div className="flex-1 overflow-y-auto overscroll-contain bg-[var(--md-surface)]">
      <div className="mx-auto w-full max-w-[1180px] px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-16">
        {/* Top Context Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 sm:mb-6">
          <div className="min-w-0">
            <h1 className="font-headline text-xl sm:text-2xl tracking-tight text-[var(--md-on-surface)]">
              Title Page
            </h1>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              Click directly on the page to edit · 12pt Courier spec-script layout
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Paper Aspect Ratio Segmented Control */}
            <div
              role="group"
              aria-label="Paper size preview"
              className="inline-flex items-center p-1 rounded-xl bg-[var(--md-surface-container)]"
            >
              <button
                type="button"
                onClick={() => setPaperSize('letter')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  paperSize === 'letter'
                    ? 'bg-[var(--md-surface-card)] text-[var(--md-on-surface)] shadow-xs'
                    : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                US Letter
              </button>
              <button
                type="button"
                onClick={() => setPaperSize('a4')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  paperSize === 'a4'
                    ? 'bg-[var(--md-surface-card)] text-[var(--md-on-surface)] shadow-xs'
                    : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                A4
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowGuides((v) => !v)}
              aria-pressed={showGuides}
              title="Toggle 1.5 inch / 1.0 inch screenplay margin guides"
              className={`min-h-[36px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                showGuides
                  ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                  : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
              }`}
            >
              <Ruler className="w-3.5 h-3.5" />
              <span>Guides</span>
            </button>
          </div>
        </div>

        {/* Main 2-Column Layout: Live Paper Sheet + Companion Details */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] gap-6 lg:gap-8 items-start">
          {/* Interactive Print-Accurate Screenplay Paper Sheet */}
          <div className="flex justify-center">
            <div
              className={`relative w-full max-w-[660px] rounded-xl bg-[#FFFFFF] text-[#111418] border border-black/12 dark:border-white/15 shadow-[0_14px_40px_rgba(10,16,22,0.12)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.45)] overflow-hidden transition-all ${
                paperSize === 'letter' ? 'aspect-[8.5/11]' : 'aspect-[210/297]'
              }`}
            >
              {/* Subtle 3-hole brass-brad binding markers along left margin when Guides enabled */}
              {showGuides && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10"
                >
                  {/* Top 1.0" margin */}
                  <div className="absolute left-0 right-0 top-[9.09%] border-t border-dashed border-[#006884]/35" />
                  {/* Bottom 1.0" margin */}
                  <div className="absolute left-0 right-0 bottom-[9.09%] border-b border-dashed border-[#006884]/35" />
                  {/* Left 1.5" binding margin */}
                  <div className="absolute top-0 bottom-0 left-[17.65%] border-l border-dashed border-[#006884]/40" />
                  {/* Right 1.0" margin */}
                  <div className="absolute top-0 bottom-0 right-[11.76%] border-r border-dashed border-[#006884]/35" />
                  {/* Center vertical guide */}
                  <div className="absolute top-[9.09%] bottom-[9.09%] left-1/2 border-l border-dotted border-[#7C6CF0]/30" />

                  {/* Punch holes on left binding edge */}
                  <div className="absolute left-[5.5%] top-[18%] w-3.5 h-3.5 rounded-full border border-[#006884]/30 bg-[#F1F7FB]" />
                  <div className="absolute left-[5.5%] top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border border-[#006884]/30 bg-[#F1F7FB]" />
                  <div className="absolute left-[5.5%] bottom-[18%] w-3.5 h-3.5 rounded-full border border-[#006884]/30 bg-[#F1F7FB]" />

                  <span className="absolute left-[18.6%] top-[2.5%] text-[9px] font-mono text-[#006884]/70">
                    1.5&quot; left · 1.0&quot; top/right/bottom
                  </span>
                </div>
              )}

              {/* True Screenplay Page Interior (1.5" left, 1.0" right, 1.0" top/bottom) */}
              <div className="font-screenplay absolute inset-0 pl-[14%] sm:pl-[17.65%] pr-[10%] sm:pr-[11.76%] py-[8%] sm:py-[9.09%] flex flex-col justify-between">
                {/* Top spacer to push Title Block to ~35% down the page (matches PDF 0.36 * pageH) */}
                <div className="flex-1 flex flex-col items-center justify-center -mt-[8%]">
                  <div className="w-full max-w-[92%] text-center">
                    {/* Editable Screenplay Title (ALL CAPS Courier, multi-line, never truncated) */}
                    <textarea
                      ref={titleTextareaRef}
                      rows={1}
                      value={script.title}
                      maxLength={SCREENPLAY_LIMITS.TITLE_MAX}
                      onChange={(e) => handleTitleChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                        }
                      }}
                      placeholder="UNTITLED SCREENPLAY"
                      aria-label="Title page screenplay title"
                      className="w-full bg-transparent text-center uppercase text-[15px] sm:text-[18px] leading-[1.45] tracking-[0.02em] text-[#111418] placeholder:text-[#111418]/30 resize-none overflow-hidden rounded-lg px-2 py-1 hover:bg-[#E2F8FF]/45 focus:bg-[#E2F8FF]/70 focus:outline-none focus:ring-2 focus:ring-[#006884]/35 transition-colors"
                    />

                    {/* Standard Spec-Script Credit Line */}
                    <div className="mt-6 sm:mt-8 text-[13px] sm:text-[15px] leading-[1.4] text-[#111418]/85 select-none">
                      Written by
                    </div>

                    {/* Editable Author Line */}
                    <input
                      type="text"
                      value={script.author}
                      maxLength={SCREENPLAY_LIMITS.AUTHOR_MAX}
                      onChange={(e) => onUpdateScript({ author: e.target.value })}
                      placeholder="Screenwriter"
                      aria-label="Written by"
                      className="mt-4 sm:mt-6 w-full bg-transparent text-center text-[13px] sm:text-[15px] leading-[1.4] text-[#111418] placeholder:text-[#111418]/30 rounded-lg px-2 py-1 hover:bg-[#E2F8FF]/45 focus:bg-[#E2F8FF]/70 focus:outline-none focus:ring-2 focus:ring-[#006884]/35 transition-colors"
                    />
                  </div>
                </div>

                {/* Bottom Row: Contact (Bottom-Left) + Draft Label / Date (Bottom-Right) */}
                <div className="grid grid-cols-[1.25fr_0.75fr] items-end gap-3 sm:gap-5 pt-4">
                  <div>
                    <textarea
                      ref={contactTextareaRef}
                      rows={2}
                      value={script.contact}
                      maxLength={SCREENPLAY_LIMITS.CONTACT_MAX}
                      onChange={(e) => onUpdateScript({ contact: e.target.value })}
                      placeholder={'Contact / Agent\nemail@studio.com\n+46 70 000 00 00'}
                      aria-label="Title page contact details"
                      className="w-full bg-transparent text-left text-[11px] sm:text-[13px] leading-[1.4] text-[#111418] placeholder:text-[#111418]/28 resize-none overflow-hidden rounded-lg px-1.5 py-1 -mx-1.5 hover:bg-[#E2F8FF]/45 focus:bg-[#E2F8FF]/70 focus:outline-none focus:ring-2 focus:ring-[#006884]/35 transition-colors"
                    />
                  </div>

                  <div className="text-right">
                    <input
                      type="text"
                      value={script.draftLabel}
                      maxLength={SCREENPLAY_LIMITS.DRAFT_LABEL_MAX}
                      onChange={(e) => onUpdateScript({ draftLabel: e.target.value })}
                      placeholder="First Draft"
                      aria-label="Draft label or date"
                      className="w-full bg-transparent text-right text-[11px] sm:text-[13px] leading-[1.4] text-[#111418] placeholder:text-[#111418]/28 rounded-lg px-1.5 py-1 -mx-1.5 hover:bg-[#E2F8FF]/45 focus:bg-[#E2F8FF]/70 focus:outline-none focus:ring-2 focus:ring-[#006884]/35 transition-colors"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Companion Details & Quick Controls Panel */}
          <aside className="space-y-5">
            {/* Quick Draft Presets */}
            <section className="rounded-2xl bg-[var(--md-surface-container-low)] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-sm text-[var(--md-on-surface)]">
                  Draft &amp; Date
                </h2>
                <span className="text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
                  {script.draftLabel.length}/{SCREENPLAY_LIMITS.DRAFT_LABEL_MAX}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {DRAFT_PRESETS.map((preset) => {
                  const isActive = script.draftLabel.trim().toLowerCase() === preset.toLowerCase();
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onUpdateScript({ draftLabel: preset })}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                          : 'bg-[var(--md-surface-card)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={handleAppendTodayToDraft}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[var(--md-surface-card)] text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <Calendar className="w-3 h-3" />
                  <span>Add Date</span>
                </button>
              </div>
            </section>

            {/* Logline (Stored with Script Metadata, kept off the spec cover page) */}
            <section className="rounded-2xl bg-[var(--md-surface-container-low)] p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="title-page-logline"
                  className="font-headline text-sm text-[var(--md-on-surface)]"
                >
                  Logline
                </label>
                <span className="text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
                  {script.logline.length}/{SCREENPLAY_LIMITS.LOGLINE_MAX}
                </span>
              </div>
              <textarea
                id="title-page-logline"
                rows={3}
                value={script.logline}
                maxLength={SCREENPLAY_LIMITS.LOGLINE_MAX}
                onChange={(e) => onUpdateScript({ logline: e.target.value })}
                placeholder="One-sentence premise for your project library and Fountain notes..."
                className="w-full px-3 py-2.5 rounded-xl bg-[var(--md-surface-card)] text-xs leading-relaxed text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/50 resize-y focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)]/40"
              />
              <p className="text-[11px] text-[var(--md-on-surface-variant)] leading-relaxed">
                Shown in your library and exported in Fountain notes. Omitted from spec-script PDF
                title pages.
              </p>
            </section>

            {/* Linked Storyboard */}
            <section className="rounded-2xl bg-[var(--md-surface-container-low)] p-4 sm:p-5 space-y-3">
              <label
                htmlFor="title-page-linked-board"
                className="block font-headline text-sm text-[var(--md-on-surface)]"
              >
                Linked Storyboard
              </label>
              <select
                id="title-page-linked-board"
                value={script.linkedBoardId || ''}
                onChange={(e) => onUpdateScript({ linkedBoardId: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-[var(--md-surface-card)] text-xs text-[var(--md-on-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)]/40"
              >
                <option value="">No linked storyboard</option>
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.aspectRatio})
                  </option>
                ))}
              </select>

              {linkedBoard && (
                <button
                  type="button"
                  onClick={() => onOpenBoard(linkedBoard.id)}
                  className="w-full min-h-[38px] px-3.5 py-2 rounded-xl bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] text-xs font-bold inline-flex items-center justify-between gap-2 hover:opacity-90 transition-opacity"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Clapperboard className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{linkedBoard.title}</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
                </button>
              )}
            </section>

            {/* Quiet Unboxed Script Summary & Actions */}
            <section className="rounded-2xl bg-[var(--md-surface-container-low)] p-4 sm:p-5 space-y-4">
              <div className="space-y-1">
                <div className="font-headline text-sm text-[var(--md-on-surface)]">
                  Document Overview
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--md-on-surface-variant)] tabular-nums">
                  <span>
                    {stats.sceneCount} {stats.sceneCount === 1 ? 'scene' : 'scenes'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    ~{script.pageCount} {script.pageCount === 1 ? 'page' : 'pages'}
                  </span>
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
                  <span aria-hidden="true">·</span>
                  <span>{stats.wordCount.toLocaleString()} words</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col gap-2">
                <button
                  type="button"
                  onClick={onBackToScript}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Script</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenExport}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5 text-[var(--md-primary)]" />
                  <span>Export PDF / FDX</span>
                </button>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
};
