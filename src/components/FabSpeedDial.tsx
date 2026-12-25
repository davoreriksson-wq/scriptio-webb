import React, { useEffect } from 'react';
import { Plus } from 'lucide-react';

export interface SpeedDialAction {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  primary?: boolean;
  disabled?: boolean;
}

interface FabSpeedDialProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  actions: SpeedDialAction[];
}

/**
 * Material Design 3 Expandable FAB Speed-Dial.
 * Concentrates contextual creation, collaboration, backup, and export actions
 * behind the single (+) button so screens stay calm and uncluttered.
 */
export const FabSpeedDial: React.FC<FabSpeedDialProps> = ({
  isOpen,
  onToggle,
  onClose,
  actions,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const visibleActions = actions.filter((a) => !a.disabled);

  return (
    <>
      {/* Subtle scrim when Speed-Dial is expanded */}
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[1px] transition-opacity"
        />
      )}

      {/* Unified thumb-reachable Speed-Dial anchor */}
      <div className="fixed right-5 bottom-6 sm:right-7 sm:bottom-7 z-50 flex flex-col items-end gap-2.5">
        {isOpen && (
          <div
            role="menu"
            aria-label="Quick actions"
            className="flex flex-col items-end gap-2 mb-1"
          >
            {visibleActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onClose();
                    action.onClick();
                  }}
                  className={`min-h-[44px] pl-4 pr-4 py-2 rounded-2xl shadow-lg inline-flex items-center gap-3 text-xs font-bold transition-transform active:scale-95 whitespace-nowrap ${
                    action.primary
                      ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                      : 'bg-[var(--md-surface-container-low)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                  }`}
                >
                  <span>{action.label}</span>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      action.primary ? 'text-[var(--md-on-primary)]' : 'text-[var(--md-primary)]'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          aria-label={isOpen ? 'Close quick actions' : 'Open quick actions'}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          onClick={onToggle}
          className="m3-fab w-14 h-14 rounded-2xl flex items-center justify-center transition-transform duration-150 active:scale-95"
        >
          <Plus
            className={`w-6 h-6 transition-transform duration-150 ${
              isOpen ? 'rotate-45' : 'rotate-0'
            }`}
          />
        </button>
      </div>
    </>
  );
};
