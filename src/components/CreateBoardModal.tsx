import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  ASPECT_RATIOS,
  BLUEPRINT_LIMITS,
  type AspectRatio,
} from '../types/storyboard';

interface CreateBoardModalProps {
  isOpen: boolean;
  defaultDirector: string;
  onClose: () => void;
  onCreate: (input: {
    title: string;
    director: string;
    description: string;
    aspectRatio: AspectRatio;
  }) => Promise<void>;
}

export const CreateBoardModal: React.FC<CreateBoardModalProps> = ({
  isOpen,
  defaultDirector,
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [director, setDirector] = useState(defaultDirector);
  const [description, setDescription] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const inputClass =
    'w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-[var(--md-surface-card)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:bg-[var(--md-surface)] transition-colors';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Please enter a storyboard title.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        title: cleanTitle,
        director: director.trim() || defaultDirector || 'Director',
        description: description.trim(),
        aspectRatio,
      });
      setTitle('');
      setDescription('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create storyboard.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-low)] p-6 pb-8 sm:pb-6 shadow-2xl">
        <div className="w-9 h-1 bg-[var(--md-outline)]/40 rounded-full mx-auto mb-5 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <h2 className="font-headline text-2xl text-[var(--md-on-surface)]">
            New Storyboard
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="new-board-title" className="block text-xs font-bold text-[var(--md-on-surface-variant)] mb-1.5">
              Production / Sequence Title
            </label>
            <input
              id="new-board-title"
              type="text"
              required
              autoFocus
              maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Harbor Chase — Act II"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="new-board-director" className="block text-xs font-bold text-[var(--md-on-surface-variant)] mb-1.5">
                Director / Artist
              </label>
              <input
                id="new-board-director"
                type="text"
                maxLength={BLUEPRINT_LIMITS.DIRECTOR_MAX}
                value={director}
                onChange={(e) => setDirector(e.target.value)}
                placeholder="Your name"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="new-board-ratio" className="block text-xs font-bold text-[var(--md-on-surface-variant)] mb-1.5">
                Frame Aspect Ratio
              </label>
              <select
                id="new-board-ratio"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                className={inputClass}
              >
                {ASPECT_RATIOS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="new-board-desc" className="block text-xs font-bold text-[var(--md-on-surface-variant)] mb-1.5">
              Scene Summary / Logline
            </label>
            <textarea
              id="new-board-desc"
              rows={3}
              maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional scene context, visual mood, or shooting notes..."
              className={`${inputClass} resize-y`}
            />
          </div>

          <p className="text-[11px] text-[var(--md-on-surface-variant)]/85 leading-relaxed">
            AI kan göra misstag. Granska viktig information och ange inga känsliga personuppgifter.
          </p>

          {error && <p className="text-xs font-bold text-[var(--md-primary)]">{error}</p>}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2 rounded-full text-xs font-bold text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-6 py-2.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {submitting ? 'Creating...' : 'Create Storyboard'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
