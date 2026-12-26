import React from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Cloud,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import {
  MATERIAL_SEEDS,
  type MaterialSeed,
  type ThemeMode,
  type ThemePreference,
} from '../hooks/useTheme';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  isOpen: boolean;
  user: User | null;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  theme: ThemeMode;
  themePreference: ThemePreference;
  onChangeThemePreference: (pref: ThemePreference) => void;
  materialSeed: MaterialSeed;
  onChangeMaterialSeed: (seed: MaterialSeed) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  user,
  authBusy,
  onSignIn,
  onSignOut,
  theme,
  themePreference,
  onChangeThemePreference,
  materialSeed,
  onChangeMaterialSeed,
  onClose,
}) => {
  if (!isOpen) return null;

  const userInitial = (user?.displayName || user?.email || 'U').charAt(0).toUpperCase();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-low)] p-6 pb-8 sm:pb-6 shadow-2xl space-y-6">
        <div className="w-9 h-1 bg-[var(--md-outline)]/40 rounded-full mx-auto -mt-1 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="settings-modal-title"
              className="font-headline text-2xl text-[var(--md-on-surface)]"
            >
              Settings
            </h2>
            <p className="mt-1 text-xs text-[var(--md-on-surface-variant)]">
              Cloud sync, appearance &amp; app install
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Account & Cross-Device Cloud Sync */}
        <section className="space-y-3 pb-5 border-b border-[var(--md-outline-variant)]">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--md-on-surface)]">
            <Cloud className="w-4 h-4 text-[var(--md-primary)]" />
            <span>Cloud Sync</span>
          </div>

          {user ? (
            <div className="p-3.5 rounded-2xl bg-[var(--md-surface-container)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center text-sm font-bold shrink-0">
                    {userInitial}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[var(--md-on-surface)] truncate">
                    {user.displayName || 'Google Account'}
                  </div>
                  <div className="text-xs text-[var(--md-on-surface-variant)] truncate">
                    {user.email}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={authBusy}
                onClick={onSignOut}
                className="min-h-[40px] px-4 py-2 rounded-full bg-[var(--md-surface-container-high)] text-xs font-bold text-[var(--md-on-surface)] inline-flex items-center gap-1.5 hover:bg-[var(--md-surface-container-highest)] transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{authBusy ? 'Signing out...' : 'Sign out'}</span>
              </button>

              <p className="w-full text-[11px] text-[var(--md-on-surface-variant)] leading-relaxed">
                All screenplays and storyboards sync automatically across your phone, tablet, and computer — and stay available offline.
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-[var(--md-surface-container)] space-y-3">
              <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                Sign in with Google to keep your screenplays and storyboards synced seamlessly across your phone, tablet, and computer. Existing local projects on this device will automatically move to your account.
              </p>
              <button
                type="button"
                disabled={authBusy}
                onClick={onSignIn}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-60"
              >
                <Cloud className="w-4 h-4" />
                <span>{authBusy ? 'Signing in...' : 'Continue with Google'}</span>
              </button>
            </div>
          )}
        </section>

        {/* Appearance: Theme Mode & Material You Color */}
        <section className="space-y-4 pb-5 border-b border-[var(--md-outline-variant)]">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--md-on-surface)]">
            <Palette className="w-4 h-4 text-[var(--md-primary)]" />
            <span>Appearance</span>
          </div>

          <div className="space-y-2">
            <span className="block text-[11px] text-[var(--md-on-surface-variant)]">
              Theme Mode
            </span>
            <div
              className="grid grid-cols-3 p-1 gap-1 rounded-full bg-[var(--md-surface-container)]"
              role="group"
              aria-label="Theme mode"
            >
              {(
                [
                  { id: 'system', label: 'Auto', icon: Monitor },
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = themePreference === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeThemePreference(item.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                        : 'bg-transparent text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="block text-[11px] text-[var(--md-on-surface-variant)]">
              Material You Color
            </span>
            <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Dynamic color theme">
              {MATERIAL_SEEDS.map((s) => {
                const selected = materialSeed === s.id;
                const bg = theme === 'dark' ? s.swatchDark : s.swatchLight;
                const useDarkCheck = theme === 'dark' || Boolean(s.darkCheckOnLight);
                return (
                  <button
                    key={s.id}
                    type="button"
                    title={s.label}
                    aria-label={`Use ${s.label} Material color`}
                    aria-pressed={selected}
                    onClick={() => onChangeMaterialSeed(s.id)}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-95 ${
                      selected
                        ? 'scale-105 shadow-md ring-2 ring-[var(--md-outline)] ring-offset-2 ring-offset-[var(--md-surface-container-low)]'
                        : 'opacity-85 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: bg }}
                  >
                    {selected && (
                      <Check
                        className={`w-4 h-4 ${
                          useDarkCheck ? 'text-[#001F29]' : 'text-white'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-[10px] font-bold">
              <div className="px-2.5 py-1.5 rounded-xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] truncate">
                Primary
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] truncate">
                Secondary
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] truncate">
                Tertiary
              </div>
            </div>
          </div>
        </section>

        {/* Mobile / PWA App Install */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--md-on-surface)]">
            <Smartphone className="w-4 h-4 text-[var(--md-primary)]" />
            <span>Install on Device</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 max-w-xs">
              <img
                src="/pwa-192x192.png?v=4"
                alt="Scriptio app icon"
                className="w-11 h-11 rounded-2xl shrink-0 shadow-xs"
              />
              <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                Add Scriptio to your phone, tablet, or desktop home screen for instant access anywhere.
              </p>
            </div>
            <PWAInstallButton />
          </div>
        </section>
      </div>
    </div>
  );
};
