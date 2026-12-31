import React, { useState } from 'react';
import { FileText, X } from 'lucide-react';
import { SCREENPLAY_LIMITS } from '../types/screenplay';
import type { Storyboard } from '../types/storyboard';

interface CreateScriptModalProps {
  isOpen: boolean;
  defaultAuthor: string;
  boards: Storyboard[];
  initialLinkedBoardId?: string;
  onClose: () => void;
  onCreate: (input: {
    title: string;
    author: string;
    logline: string;
    draftLabel: string;
    linkedBoardId: string;
  }) => Promise<void>;
}

export const CreateScriptModal: React.FC<CreateScriptModalProps> = ({
  isOpen,
  defaultAuthor,
  boards,
  initialLinkedBoardId = '',
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState(defaultAuthor);
  const [draftLabel, setDraftLabel] = useState('First Draft');
  const [logline, setLogline] = useState('');
  const [linkedBoardId, setLinkedBoardId] = useState(initialLinkedBoardId);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onCreate({
        title: title.trim(),
        author: author.trim() || defaultAuthor || 'Writer',
        logline: logline.trim(),
        draftLabel: draftLabel.trim() || 'First Draft',
        linkedBoardId,
      });
      setTitle('');
      setLogline('');
      setDraftLabel('First Draft');
      setLinkedBoardId('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-[28px] bg-[var(--md-surface-container-high)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--md-outline-variant)]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-headline text-lg leading-tight">New Screenplay</h2>
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                Standard Courier 12pt format · US Letter / A4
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <label className="block">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[10px] uppercase tracking-widest text-[var(--md-on-surface-variant)]">
                Screenplay Title *
              </span>
              <span className="text-[10px] text-[var(--md-on-surface-variant)] tabular-nums">
                {title.length}/{SCREENPLAY_LIMITS.TITLE_MAX}
              </span>
            </div>
            <textarea
              rows={2}
              required
              autoFocus
              maxLength={SCREENPLAY_LIMITS.TITLE_MAX}
              value={title}
              onChange={(e) =>
                setTitle(e.target.value.replace(/\r?\n/g, ' ').slice(0, SCREENPLAY_LIMITS.TITLE_MAX))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                }
              }}
              placeholder="e.g. THE MIDNIGHT HARBOR"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--md-surface-card)] text-sm font-bold leading-snug resize-none focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)]/40"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-[10px] uppercase tracking-widest text-[var(--md-on-surface-variant)] mb-1">
                Written By
              </span>
              <input
                type="text"
                maxLength={SCREENPLAY_LIMITS.AUTHOR_MAX}
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Writer name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--md-surface-card)] text-xs focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-[10px] uppercase tracking-widest text-[var(--md-on-surface-variant)] mb-1">
                Draft Label
              </span>
              <input
                type="text"
                maxLength={SCREENPLAY_LIMITS.DRAFT_LABEL_MAX}
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                placeholder="First Draft"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--md-surface-card)] text-xs focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="block text-[10px] uppercase tracking-widest text-[var(--md-on-surface-variant)] mb-1">
              Logline (optional)
            </span>
            <textarea
              rows={2}
              maxLength={SCREENPLAY_LIMITS.LOGLINE_MAX}
              value={logline}
              onChange={(e) => setLogline(e.target.value)}
              placeholder="One-sentence premise..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--md-surface-card)] text-xs resize-none focus:outline-none"
            />
          </label>

          {boards.length > 0 && (
            <label className="block">
              <span className="block text-[10px] uppercase tracking-widest text-[var(--md-on-surface-variant)] mb-1">
                Link to Storyboard (optional)
              </span>
              <select
                value={linkedBoardId}
                onChange={(e) => setLinkedBoardId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--md-surface-card)] text-xs focus:outline-none"
              >
                <option value="">Not linked yet</option>
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.aspectRatio})
                  </option>
                ))}
              </select>
            </label>
          )}

          <p className="text-[11px] text-[var(--md-on-surface-variant)]/85 leading-relaxed">
            AI kan göra misstag. Granska viktig information och ange inga känsliga personuppgifter.
          </p>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--md-outline-variant)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full text-xs text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-highest)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || submitting}
              className="px-5 py-2.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold disabled:opacity-40"
            >
              {submitting ? 'Creating...' : 'Create Screenplay'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
