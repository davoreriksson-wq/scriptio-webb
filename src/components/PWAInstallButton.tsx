import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--md-surface-container)] text-xs font-bold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] transition-colors whitespace-nowrap shrink-0"
      >
        <Smartphone className="w-4 h-4 text-[var(--md-primary)]" />
        Install App
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-low)] p-6 pb-8 sm:pb-6 shadow-2xl">
            <div className="w-9 h-1 bg-[var(--md-outline)]/40 rounded-full mx-auto mb-5 sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/pwa-192x192.png?v=3"
                  alt="Scriptio app icon"
                  className="w-10 h-10 rounded-xl shrink-0 shadow-xs"
                />
                <h2 className="font-headline text-xl text-[var(--md-on-surface)]">
                  Install Scriptio
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-[var(--md-on-surface-variant)] list-decimal list-inside">
                <li>Tap the <strong>Share</strong> button in Safari.</li>
                <li>Select <strong>Add to Home Screen</strong>.</li>
                <li>Launch fullscreen for offline sketching.</li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-[var(--md-on-surface-variant)] list-decimal list-inside">
                <li>Open this app in Chrome on Android or desktop.</li>
                <li>Tap the menu (<strong>⋮</strong>) and choose <strong>Install app</strong>.</li>
                <li>All sketches, fonts, and PDF export work offline once installed.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold hover:opacity-90 transition-opacity"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
