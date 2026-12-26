import { useEffect, useState } from 'react';
import {
  SCRIPTIO_DARK_SCHEME,
  SCRIPTIO_LIGHT_SCHEME,
  type MaterialColorScheme,
} from '../theme/materialYou';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ThemeMode = 'light' | 'dark';
export type MaterialSeed =
  | 'scriptio'
  | 'pixel-blue'
  | 'crimson'
  | 'sage'
  | 'ochre'
  | 'indigo';

export interface MaterialSeedOption {
  id: MaterialSeed;
  label: string;
  swatchLight: string;
  swatchDark: string;
  /** True when the light-mode swatch needs dark ink for WCAG AA contrast. */
  darkCheckOnLight?: boolean;
}

export const MATERIAL_SEEDS: MaterialSeedOption[] = [
  {
    id: 'scriptio',
    label: 'Scriptio Cyan',
    swatchLight: '#51DCFF',
    swatchDark: '#51DCFF',
    darkCheckOnLight: true,
  },
  { id: 'pixel-blue', label: 'Pixel Blue', swatchLight: '#1B5EBA', swatchDark: '#A9C7FF' },
  { id: 'crimson', label: 'Slate Red', swatchLight: '#B83220', swatchDark: '#FFB4A8' },
  { id: 'sage', label: 'Android Sage', swatchLight: '#2B6B46', swatchDark: '#93D8AA' },
  { id: 'ochre', label: 'Cinema Ochre', swatchLight: '#8C5A00', swatchDark: '#F5BF65' },
  { id: 'indigo', label: 'Material Indigo', swatchLight: '#5147B8', swatchDark: '#C4BFFF' },
];

const THEME_PREF_KEY = 'scriptio_theme_pref';
const LEGACY_THEME_PREF_KEY = 'slateframe_theme_pref';
const LEGACY_THEME_KEY = 'slateframe_theme';
const SEED_KEY = 'scriptio_m3_seed';

function getSystemTheme(): ThemeMode {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'dark';
}

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(() => {
    try {
      const saved =
        localStorage.getItem(THEME_PREF_KEY) ||
        localStorage.getItem(LEGACY_THEME_PREF_KEY) ||
        localStorage.getItem(LEGACY_THEME_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'system';
  });

  const [systemTheme, setSystemTheme] = useState<ThemeMode>(getSystemTheme);

  const [seed, setSeed] = useState<MaterialSeed>(() => {
    try {
      const saved = localStorage.getItem(SEED_KEY) as MaterialSeed | null;
      if (saved && MATERIAL_SEEDS.some((s) => s.id === saved)) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'scriptio';
  });

  const resolvedTheme: ThemeMode = preference === 'system' ? systemTheme : preference;
  const scheme: MaterialColorScheme =
    resolvedTheme === 'dark' ? SCRIPTIO_DARK_SCHEME : SCRIPTIO_LIGHT_SCHEME;

  // Listen for OS / mobile system light-dark changes in real time
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Apply resolved dark class, Material You seed attribute, and browser chrome theme-color
  useEffect(() => {
    const root = document.documentElement;
    const isDark = resolvedTheme === 'dark';
    root.classList.toggle('dark', isDark);
    root.setAttribute('data-m3-seed', seed);

    // Keep mobile status bar / PWA chrome color synced with manual Light/Dark override
    let dynamicMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"][data-dynamic="true"]'
    );
    if (!dynamicMeta) {
      dynamicMeta = document.createElement('meta');
      dynamicMeta.name = 'theme-color';
      dynamicMeta.setAttribute('data-dynamic', 'true');
      document.head.appendChild(dynamicMeta);
    }
    dynamicMeta.content = isDark ? SCRIPTIO_DARK_SCHEME.surface : SCRIPTIO_LIGHT_SCHEME.surface;

    try {
      localStorage.setItem(THEME_PREF_KEY, preference);
      localStorage.setItem(LEGACY_THEME_PREF_KEY, preference);
      localStorage.setItem(SEED_KEY, seed);
    } catch {
      // Ignore storage quota errors
    }
  }, [resolvedTheme, preference, seed]);

  const toggleTheme = () => {
    setPreference((prev) => {
      if (prev === 'system') return systemTheme === 'dark' ? 'light' : 'dark';
      return prev === 'dark' ? 'light' : 'dark';
    });
  };

  return {
    theme: resolvedTheme,
    scheme,
    preference,
    setPreference,
    toggleTheme,
    seed,
    setSeed,
  };
}
