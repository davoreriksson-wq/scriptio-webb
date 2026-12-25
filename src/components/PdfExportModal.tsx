import React, { useState } from 'react';
import { FileDown, X } from 'lucide-react';
import { exportStoryboardToPdf } from '../lib/pdfExport';
import {
  formatDurationMinutes,
  type PdfExportOptions,
  type Storyboard,
  type StoryboardFrame,
} from '../types/storyboard';

interface PdfExportModalProps {
  isOpen: boolean;
  board: Storyboard | null;
  frames: StoryboardFrame[];
  onClose: () => void;
}

const LAYOUT_OPTIONS: {
  id: PdfExportOptions['layout'];
  title: string;
  subtitle: string;
  perPage: number;
}[] = [
  {
    id: '2x2',
    title: '2 × 2 Classic Grid',
    subtitle: '4 frames per page · Balanced sketches & notes',
    perPage: 4,
  },
  {
    id: '3x2',
    title: '3 × 2 Overview Sheet',
    subtitle: '6 frames per page · Compact director board',
    perPage: 6,
  },
  {
    id: '1x2',
    title: '1 × 2 Shooting Script',
    subtitle: '2 frames per page · Full action, dialogue & SFX',
    perPage: 2,
  },
];

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  isOpen,
  board,
  frames,
  onClose,
}) => {
  const [options, setOptions] = useState<PdfExportOptions>({
    layout: '2x2',
    orientation: 'landscape',
    paperSize: 'letter',
    includeCameraSpecs: true,
    includeDialogueAndAudio: true,
    includeTimecodes: true,
    includeGridOverlay: false,
    includeHeaderAndPages: true,
  });
  const [exporting, setExporting] = useState(false);

  if (!isOpen || !board) return null;

  const perPage = LAYOUT_OPTIONS.find((l) => l.id === options.layout)?.perPage || 4;
  const pageCount = Math.max(1, Math.ceil(frames.length / perPage));
  const totalRuntime = frames.reduce((sum, f) => sum + (f.durationSec || 0), 0);

  const handleExport = () => {
    setExporting(true);
    try {
      exportStoryboardToPdf(board, frames, options);
      setTimeout(() => {
        setExporting(false);
        onClose();
      }, 250);
    } catch (err) {
      console.error('PDF export failed:', err);
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-low)] p-6 pb-8 sm:pb-6 shadow-2xl space-y-5">
        <div className="w-9 h-1 bg-[var(--md-outline)]/40 rounded-full mx-auto -mt-1 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-headline text-2xl text-[var(--md-on-surface)]">
              Export Production PDF
            </h2>
            <p className="mt-1 text-xs text-[var(--md-on-surface-variant)] tabular-nums">
              Courier · {frames.length} {frames.length === 1 ? 'shot' : 'shots'}
              {totalRuntime > 0 ? ` · ${formatDurationMinutes(totalRuntime)}` : ''} · {pageCount}{' '}
              {pageCount === 1 ? 'page' : 'pages'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-bold text-[var(--md-on-surface-variant)]">
            Page Layout
          </span>
          <div className="space-y-2">
            {LAYOUT_OPTIONS.map((item) => {
              const selected = options.layout === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setOptions((prev) => ({ ...prev, layout: item.id }))}
                  className={`w-full min-h-[54px] px-4 py-3 rounded-2xl text-left transition-colors ${
                    selected
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'bg-[var(--md-surface)] hover:bg-[var(--md-surface-container)]'
                  }`}
                >
                  <div className="text-xs font-bold text-[var(--md-on-surface)]">
                    {item.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--md-on-surface-variant)]">
                    {item.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="block text-xs font-bold text-[var(--md-on-surface-variant)] mb-1.5">
              Orientation
            </span>
            <div className="grid grid-cols-2 p-1 gap-1 rounded-full bg-[var(--md-surface-container)]">
              {(['landscape', 'portrait'] as const).map((orient) => (
                <button
                  key={orient}
                  type="button"
                  onClick={() => setOptions((prev) => ({ ...prev, orientation: orient }))}
                  className={`min-h-[36px] rounded-full text-xs font-bold capitalize transition-colors ${
                    options.orientation === orient
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
                  }`}
                >
                  {orient}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-bold text-[var(--md-on-surface-variant)] mb-1.5">
              Paper Format
            </span>
            <div className="grid grid-cols-2 p-1 gap-1 rounded-full bg-[var(--md-surface-container)]">
              {(
                [
                  { id: 'letter', label: 'US Letter' },
                  { id: 'a4', label: 'A4' },
                ] as const
              ).map((paper) => (
                <button
                  key={paper.id}
                  type="button"
                  onClick={() => setOptions((prev) => ({ ...prev, paperSize: paper.id }))}
                  className={`min-h-[36px] rounded-full text-xs font-bold transition-colors ${
                    options.paperSize === paper.id
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
                  }`}
                >
                  {paper.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <span className="block text-xs font-bold text-[var(--md-on-surface-variant)]">
            Include in PDF
          </span>
          {(
            [
              { key: 'includeCameraSpecs', label: 'Camera specs (shot size, lens, angle, movement)' },
              { key: 'includeDialogueAndAudio', label: 'Dialogue lines & audio/SFX notes' },
              { key: 'includeTimecodes', label: 'Shot durations (min) & timecodes (uncheck to hide)' },
              { key: 'includeGridOverlay', label: 'Rule-of-thirds composition grid on sketches' },
              { key: 'includeHeaderAndPages', label: 'Production header & page numbering' },
            ] as const
          ).map((toggle) => (
            <label
              key={toggle.key}
              className="flex items-center gap-3 min-h-[42px] px-3 py-1.5 rounded-2xl hover:bg-[var(--md-surface-container)] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={options[toggle.key]}
                onChange={(e) =>
                  setOptions((prev) => ({ ...prev, [toggle.key]: e.target.checked }))
                }
                className="w-4 h-4 rounded accent-[var(--md-primary)]"
              />
              <span className="text-xs text-[var(--md-on-surface)]">{toggle.label}</span>
            </label>
          ))}
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-full text-xs font-bold text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)]"
          >
            Close
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            <FileDown className="w-4 h-4" />
            <span>{exporting ? 'Generating...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
