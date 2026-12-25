import React, { useState } from 'react';
import { Check, Download, FileCode2, FileText, X } from 'lucide-react';
import { exportScreenplayToFdx, exportScreenplayToFountain } from '../lib/screenplayFormats';
import { exportScreenplayToPdf } from '../lib/scriptPdfExport';
import {
  computeScreenplayStats,
  formatMinutes,
  type Screenplay,
  type ScreenplayPdfOptions,
} from '../types/screenplay';
import type { StoryboardFrame } from '../types/storyboard';

interface ScriptPdfExportModalProps {
  isOpen: boolean;
  script: Screenplay;
  linkedShotsByScene: Record<string, StoryboardFrame[]>;
  onClose: () => void;
}

type ExportFormat = 'pdf' | 'fdx' | 'fountain';

export const ScriptPdfExportModal: React.FC<ScriptPdfExportModalProps> = ({
  isOpen,
  script,
  linkedShotsByScene,
  onClose,
}) => {
  const [format, setFormat] = useState<ExportFormat>('pdf');
  const [options, setOptions] = useState<ScreenplayPdfOptions>({
    paperSize: 'letter',
    includeTitlePage: true,
    includeSceneNumbers: false,
    includeSceneDurations: true,
    includePageNumbers: true,
    includeLinkedShotTags: false,
    autoContd: true,
    pageBreakContd: true,
    boldSceneHeadings: false,
  });

  const [exporting, setExporting] = useState(false);
  const [exportedDone, setExportedDone] = useState(false);

  if (!isOpen) return null;

  const stats = computeScreenplayStats(script.elements);

  const handleDownload = () => {
    setExporting(true);
    try {
      if (format === 'pdf') {
        exportScreenplayToPdf(script, options, linkedShotsByScene);
      } else if (format === 'fdx') {
        exportScreenplayToFdx(script);
      } else {
        exportScreenplayToFountain(script);
      }
      setExportedDone(true);
      setTimeout(() => setExportedDone(false), 2500);
    } finally {
      setExporting(false);
    }
  };

  const toggleOption = (key: keyof Omit<ScreenplayPdfOptions, 'paperSize'>) => {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const formatButtonLabel =
    format === 'pdf'
      ? 'Download PDF'
      : format === 'fdx'
      ? 'Download .FDX'
      : 'Download .Fountain';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-high)] shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--md-outline-variant)]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-headline text-lg leading-tight">Export Screenplay</h2>
              <p className="text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
                {script.sceneCount} {script.sceneCount === 1 ? 'scene' : 'scenes'} ·{' '}
                {script.pageCount} {script.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                {stats.plannedSceneMinutes > 0
                  ? formatMinutes(stats.plannedSceneMinutes)
                  : `~${script.pageCount} min`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-highest)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Format selector: PDF, Final Draft (.fdx), Fountain (.fountain) */}
          <div>
            <div className="text-[10px] uppercase tracking-widest text-[var(--md-on-surface-variant)] mb-2">
              File Format
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'pdf', label: 'PDF', sub: '12pt Courier' },
                  { id: 'fdx', label: 'Final Draft', sub: '.fdx XML' },
                  { id: 'fountain', label: 'Fountain', sub: '.fountain text' },
                ] as const
              ).map((item) => {
                const active = format === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFormat(item.id)}
                    className={`p-3 rounded-xl text-left transition-colors ${
                      active
                        ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                        : 'bg-[var(--md-surface-card)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)]'
                    }`}
                  >
                    <div className="text-xs font-bold">{item.label}</div>
                    <div className="text-[10px] opacity-75 mt-0.5">{item.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {format === 'pdf' ? (
            <>
              {/* Paper size */}
              <div>
                <div className="text-[10px] uppercase tracking-widest text-[var(--md-on-surface-variant)] mb-2">
                  Paper Size
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: 'letter', label: 'US Letter (8.5" × 11")', sub: 'Hollywood standard' },
                      { value: 'a4', label: 'A4 (210 × 297 mm)', sub: 'European standard' },
                    ] as const
                  ).map((paper) => (
                    <button
                      key={paper.value}
                      type="button"
                      onClick={() => setOptions((prev) => ({ ...prev, paperSize: paper.value }))}
                      className={`p-3 rounded-xl text-left transition-colors ${
                        options.paperSize === paper.value
                          ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                          : 'bg-[var(--md-surface-card)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)]'
                      }`}
                    >
                      <div className="text-xs font-bold">{paper.label}</div>
                      <div className="text-[10px] opacity-75 mt-0.5">{paper.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Formatting toggles */}
              <div className="space-y-2">
                <div className="text-[10px] uppercase tracking-widest text-[var(--md-on-surface-variant)] mb-1">
                  Include in PDF
                </div>
                {(
                  [
                    {
                      key: 'includeTitlePage',
                      label: 'Title Page',
                      desc: '12pt Courier title, writer credit, contact bottom-left (unnumbered)',
                    },
                    {
                      key: 'includePageNumbers',
                      label: 'Page Numbers',
                      desc: 'Top-right at 0.5" starting on page 2 (2.)',
                    },
                    {
                      key: 'pageBreakContd',
                      label: "Dialogue Page Breaks ((MORE) / (CONT'D))",
                      desc: "Insert (MORE) and CHARACTER (CONT'D) when dialogue spans a page break",
                    },
                    {
                      key: 'autoContd',
                      label: "Automatic (CONT'D)",
                      desc: "Add (CONT'D) when the same character resumes speaking after action",
                    },
                    {
                      key: 'includeSceneDurations',
                      label: 'Scene Durations (min)',
                      desc: 'Print each scene duration in minutes on the scene heading (uncheck to hide)',
                    },
                    {
                      key: 'includeSceneNumbers',
                      label: 'Scene Numbers (Shooting Script)',
                      desc: 'Print scene numbers in left and right margins (off for spec scripts)',
                    },
                    {
                      key: 'boldSceneHeadings',
                      label: 'Bold Scene Headings',
                      desc: 'Optional bold weight for sluglines (off for classic spec format)',
                    },
                    {
                      key: 'includeLinkedShotTags',
                      label: 'Storyboard Shot References',
                      desc: 'Print linked storyboard shot numbers beneath each scene heading',
                    },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[var(--md-surface-card)] cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-bold text-[var(--md-on-surface)]">
                        {item.label}
                      </div>
                      <div className="text-[10px] text-[var(--md-on-surface-variant)] mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(options[item.key])}
                      onChange={() => toggleOption(item.key)}
                      className="mt-1 h-4 w-4 accent-[var(--md-primary)]"
                    />
                  </label>
                ))}
              </div>
            </>
          ) : (
            <div className="p-4 rounded-2xl bg-[var(--md-surface-card)] space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--md-on-surface)]">
                <FileCode2 className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
                <span>
                  {format === 'fdx'
                    ? 'Final Draft Compatible (.fdx)'
                    : 'Open Screenplay Standard (.fountain)'}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--md-on-surface-variant)]">
                {format === 'fdx'
                  ? 'Exports standard Final Draft XML including your title page, scene headings, action, characters, parentheticals, dialogue, transitions, beat summaries, and script notes. Opens directly in Final Draft, Fade In, WriterDuet, Highland, and Scriptio.'
                  : 'Exports clean plain-text Fountain markup with title metadata, standard screenplay formatting, beat summaries, and notes. Editable anywhere and re-importable into Scriptio.'}
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[var(--md-outline-variant)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full text-xs font-bold text-[var(--md-primary)] hover:bg-[var(--md-surface-container-highest)]"
            >
              Close
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={exporting}
              className="px-5 py-2.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold inline-flex items-center gap-2 disabled:opacity-40"
            >
              {exportedDone ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
              {exportedDone ? 'Downloaded' : formatButtonLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
