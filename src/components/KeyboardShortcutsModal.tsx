import React, { useEffect, useState } from 'react';
import { Keyboard, X } from 'lucide-react';
import { isMacPlatform } from '../utils/screenplaySuggestions';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  initialMode: 'screenplay' | 'storyboard';
  onClose: () => void;
}

interface ShortcutRow {
  label: string;
  keys: string[];
  altKeys?: string[];
}

interface ShortcutSection {
  title: string;
  rows: ShortcutRow[];
}

function getScreenplaySections(isMac: boolean): ShortcutSection[] {
  const mod = isMac ? '⌘' : 'Ctrl';
  const alt = isMac ? '⌥' : 'Alt';
  const shift = isMac ? '⇧' : 'Shift';

  return [
    {
      title: 'Format Elements (Final Draft)',
      rows: [
        { label: 'Scene Heading (Slugline)', keys: [alt, '1'], altKeys: [mod, '1'] },
        { label: 'Action', keys: [alt, '2'], altKeys: [mod, '2'] },
        { label: 'Character', keys: [alt, '3'], altKeys: [mod, '3'] },
        { label: 'Parenthetical', keys: [alt, '4'], altKeys: [mod, '4'] },
        { label: 'Dialogue', keys: [alt, '5'], altKeys: [mod, '5'] },
        { label: 'Transition', keys: [alt, '6'], altKeys: [mod, '6'] },
        { label: 'Shot', keys: [alt, '7'], altKeys: [mod, '7'] },
      ],
    },
    {
      title: 'Smart Flow & Next Step',
      rows: [
        { label: 'Next logical element (Enter)', keys: ['Enter'] },
        { label: 'Switch format / accept SmartType', keys: ['Tab'] },
        { label: 'Previous format', keys: [shift, 'Tab'] },
        { label: 'Open Next-Step Element Picker', keys: [mod, 'Space'] },
        { label: 'Apply top next-step suggestion', keys: [alt, 'Enter'] },
        { label: 'Soft line break inside block', keys: [shift, 'Enter'] },
        { label: 'Move between script blocks', keys: ['↑', '↓'] },
      ],
    },
    {
      title: 'Scenes, Views & Editing',
      rows: [
        { label: 'Insert new scene', keys: [mod, shift, 'N'] },
        { label: 'Move active scene up / down', keys: [alt, '↑ / ↓'] },
        { label: 'Toggle scene beat & note', keys: [mod, shift, 'M'] },
        { label: 'Find in script', keys: [mod, 'F'] },
        { label: 'Find & Replace', keys: [mod, 'H'] },
        { label: 'Toggle Outline, Cast & Stats', keys: [mod, '\\'] },
        { label: 'Toggle Beat Board Cards / Script', keys: [mod, shift, 'B'] },
        { label: 'Export PDF / FDX / Fountain', keys: [mod, 'P'] },
        { label: 'Undo / Redo', keys: [mod, 'Z'], altKeys: [mod, shift, 'Z'] },
        { label: 'Keyboard shortcuts', keys: [mod, '/'] },
      ],
    },
  ];
}

function getStoryboardSections(isMac: boolean): ShortcutSection[] {
  const mod = isMac ? '⌘' : 'Ctrl';
  const shift = isMac ? '⇧' : 'Shift';

  return [
    {
      title: 'Drawing Tools',
      rows: [
        { label: 'Pen', keys: ['B'] },
        { label: 'Pencil', keys: ['P'] },
        { label: 'Marker', keys: ['M'] },
        { label: 'Eraser', keys: ['E'] },
        { label: 'Line', keys: ['L'] },
        { label: 'Rectangle', keys: ['R'] },
        { label: 'Arrow', keys: ['A'] },
        { label: 'Brush size smaller / larger', keys: ['[', ']'] },
      ],
    },
    {
      title: 'Shots & Workspace',
      rows: [
        { label: 'Previous / Next shot', keys: ['← / ↑', '→ / ↓'] },
        { label: 'Add new shot', keys: ['N'] },
        { label: 'Duplicate active shot', keys: ['D'] },
        { label: 'Toggle Slides / Grid view', keys: ['G'] },
        { label: 'Toggle Shot Inspector & Stats', keys: ['I'] },
        { label: 'Export Storyboard PDF', keys: [mod, 'P'] },
        { label: 'Undo / Redo stroke', keys: [mod, 'Z'], altKeys: [mod, shift, 'Z'] },
        { label: 'Keyboard shortcuts', keys: [mod, '/'] },
      ],
    },
  ];
}

const KeyCap: React.FC<{ label: string }> = ({ label }) => (
  <kbd className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 rounded-md bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/70 font-mono text-[11px] font-bold text-[var(--md-on-surface)] tabular-nums whitespace-nowrap">
    {label}
  </kbd>
);

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  initialMode,
  onClose,
}) => {
  const [mode, setMode] = useState<'screenplay' | 'storyboard'>(initialMode);
  const isMac = isMacPlatform();

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sections =
    mode === 'screenplay' ? getScreenplaySections(isMac) : getStoryboardSections(isMac);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-modal-title"
        className="w-full max-w-2xl max-h-[85dvh] rounded-3xl bg-[var(--md-surface-card)] text-[var(--md-on-surface)] shadow-2xl border border-[var(--md-outline-variant)]/60 flex flex-col overflow-hidden"
      >
        <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[var(--md-outline-variant)]/50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Keyboard className="w-5 h-5 text-[var(--md-primary)] shrink-0" />
            <h2
              id="shortcuts-modal-title"
              className="font-headline text-base sm:text-lg font-bold tracking-tight truncate"
            >
              Keyboard Shortcuts
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="tablist"
              aria-label="Shortcut category"
              className="flex items-center gap-0.5 p-1 rounded-xl bg-[var(--md-surface-container)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'screenplay'}
                onClick={() => setMode('screenplay')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  mode === 'screenplay'
                    ? 'bg-[var(--md-surface-card)] text-[var(--md-on-surface)] shadow-xs'
                    : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                Screenplay
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'storyboard'}
                onClick={() => setMode('storyboard')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  mode === 'storyboard'
                    ? 'bg-[var(--md-surface-card)] text-[var(--md-on-surface)] shadow-xs'
                    : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                Storyboard
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close keyboard shortcuts"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-5">
          {sections.map((section) => (
            <div key={section.title}>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)] mb-2">
                {section.title}
              </h3>
              <div className="divide-y divide-[var(--md-outline-variant)]/35 rounded-2xl bg-[var(--md-surface-container-low)] px-3.5">
                {section.rows.map((row) => (
                  <div
                    key={row.label}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-[var(--md-on-surface)]">{row.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="inline-flex items-center gap-1">
                        {row.keys.map((k, i) => (
                          <KeyCap key={`${row.label}-k-${i}`} label={k} />
                        ))}
                      </span>
                      {row.altKeys && (
                        <>
                          <span className="text-[10px] text-[var(--md-on-surface-variant)]">or</span>
                          <span className="inline-flex items-center gap-1">
                            {row.altKeys.map((k, i) => (
                              <KeyCap key={`${row.label}-ak-${i}`} label={k} />
                            ))}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="shrink-0 px-5 sm:px-6 py-3 border-t border-[var(--md-outline-variant)]/50 flex items-center justify-between gap-3 text-[11px] text-[var(--md-on-surface-variant)]">
          <span>
            Tip: Type <span className="font-screenplay font-bold text-[var(--md-on-surface)]">INT.</span> or{' '}
            <span className="font-screenplay font-bold text-[var(--md-on-surface)]">EXT.</span> to auto-format a Scene Heading, or{' '}
            <span className="font-screenplay font-bold text-[var(--md-on-surface)]">(</span> inside Dialogue for a Parenthetical.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-xs font-bold text-[var(--md-on-surface)] shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
