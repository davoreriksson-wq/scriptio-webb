import { useEffect, useState } from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ThemeMode = 'light' | 'dark';
export type MaterialSeed = 'pixel-blue' | 'crimson' | 'sage' | 'ochre' | 'indigo';

export const MATERIAL_SEEDS: { id: MaterialSeed; label: string; swatchLight: string; swatchDark: string }[] = [
  { id: 'pixel-blue', label: 'Pixel Blue', swatchLight: '#1B5EBA', swatchDark: '#A9C7FF' },
  { id: 'crimson', label: 'Slate Red', swatchLight: '#B83220', swatchDark: '#FFB4A8' },
  { id: 'sage', label: 'Android Sage', swatchLight: '#2B6B46', swatchDark: '#93D8AA' },
  { id: 'ochre', label: 'Cinema Ochre', swatchLight: '#8C5A00', swatchDark: '#F5BF65' },
  { id: 'indigo', label: 'Material Indigo', swatchLight: '#5147B8', swatchDark: '#C4BFFF' },
];

function getSystemTheme(): ThemeMode {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'dark';
}

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem('slateframe_theme_pref') || localStorage.getItem('slateframe_theme');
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
      const saved = localStorage.getItem('slateframe_m3_seed') as MaterialSeed | null;
      if (saved && MATERIAL_SEEDS.some((s) => s.id === saved)) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'pixel-blue';
  });

  const resolvedTheme: ThemeMode = preference === 'system' ? systemTheme : preference;

  // Listen for OS / Android system light-dark changes in real time
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Apply resolved dark class & Material You seed attribute to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.setAttribute('data-m3-seed', seed);

    try {
      localStorage.setItem('slateframe_theme_pref', preference);
      localStorage.setItem('slateframe_m3_seed', seed);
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
    preference,
    setPreference,
    toggleTheme,
    seed,
    setSeed,
  };
}
