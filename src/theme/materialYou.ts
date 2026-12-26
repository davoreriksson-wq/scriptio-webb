/**
 * Scriptio Material You (Material Design 3) Theme System
 *
 * Seed colors:
 * - Primary:   #51DCFF (Scriptio bright cyan)
 * - Secondary: #006780 (Deep cyan-blue for secondary components & supporting surfaces)
 * - Tertiary:  #7C6CF0 (Muted indigo-violet accent for status, highlights & details)
 *
 * All foreground/background token pairs are calibrated to meet or exceed WCAG 2.1 AA
 * (>= 4.5:1 normal text) in both cool light surfaces and deep slate-navy dark surfaces.
 */

export const SCRIPTIO_SEED_COLORS = {
  primary: '#51DCFF',
  secondary: '#006780',
  tertiary: '#7C6CF0',
} as const;

export type TonalStep =
  | 0
  | 4
  | 6
  | 10
  | 12
  | 17
  | 20
  | 22
  | 24
  | 30
  | 40
  | 50
  | 60
  | 70
  | 80
  | 87
  | 90
  | 92
  | 94
  | 95
  | 96
  | 98
  | 99
  | 100;

export interface MaterialTonalPalettes {
  primary: Record<0 | 10 | 20 | 30 | 40 | 50 | 60 | 70 | 80 | 90 | 95 | 99 | 100, string>;
  secondary: Record<0 | 10 | 20 | 30 | 40 | 50 | 60 | 70 | 80 | 90 | 95 | 99 | 100, string>;
  tertiary: Record<0 | 10 | 20 | 30 | 40 | 50 | 60 | 70 | 80 | 90 | 95 | 99 | 100, string>;
  neutral: Record<
    0 | 4 | 6 | 10 | 12 | 17 | 20 | 22 | 24 | 30 | 40 | 50 | 60 | 70 | 80 | 87 | 90 | 92 | 94 | 95 | 96 | 98 | 99 | 100,
    string
  >;
  neutralVariant: Record<0 | 10 | 20 | 30 | 40 | 50 | 60 | 70 | 80 | 90 | 95 | 99 | 100, string>;
}

/**
 * Complete Material Design 3 Tonal Palettes derived from Scriptio's seed colors.
 */
export const SCRIPTIO_TONAL_PALETTES: MaterialTonalPalettes = {
  // Primary hue anchored on #51DCFF
  primary: {
    0: '#000000',
    10: '#001F29',
    20: '#002C39',
    30: '#004D62',
    40: '#006884',
    50: '#0084A6',
    60: '#0EA1C9',
    70: '#30BFE6',
    80: '#51DCFF',
    90: '#C4F1FF',
    95: '#E2F8FF',
    99: '#F6FDFF',
    100: '#FFFFFF',
  },
  // Secondary hue anchored on #006780
  secondary: {
    0: '#000000',
    10: '#001E27',
    20: '#003544',
    30: '#004E62',
    40: '#006780',
    50: '#1D819B',
    60: '#419CB5',
    70: '#60B7D0',
    80: '#7CD2EA',
    90: '#CBEAF5',
    95: '#E3F5FB',
    99: '#F6FCFE',
    100: '#FFFFFF',
  },
  // Tertiary hue anchored on #7C6CF0
  tertiary: {
    0: '#000000',
    10: '#1B0D6B',
    20: '#2A1B86',
    30: '#4133A5',
    40: '#5A49CE',
    50: '#7C6CF0',
    60: '#9588F7',
    70: '#AEA4FB',
    80: '#C5BDFF',
    90: '#E5E0FF',
    95: '#F2EFFF',
    99: '#FCF8FF',
    100: '#FFFFFF',
  },
  // Cool slate-blue neutral palette (deep navy-slate in dark mode, crisp ice-cool in light mode)
  neutral: {
    0: '#000000',
    4: '#0A1016',
    6: '#0F161D',
    10: '#101C24',
    12: '#151E27',
    17: '#1A242F',
    20: '#222E3B',
    22: '#2B3948',
    24: '#314050',
    30: '#3D4E5A',
    40: '#546674',
    50: '#697B89',
    60: '#8396A4',
    70: '#9FB1BF',
    80: '#BBCBD7',
    87: '#D2E2ED',
    90: '#DCE9F2',
    92: '#E5EFF6',
    94: '#EDF5FA',
    95: '#F1F7FB',
    96: '#F5FAFD',
    98: '#F9FCFE',
    99: '#FCFDFE',
    100: '#FFFFFF',
  },
  // Cool desaturated cyan-slate neutral variant for outlines & supporting text
  neutralVariant: {
    0: '#000000',
    10: '#15222B',
    20: '#24333E',
    30: '#2D3B4A',
    40: '#3D4E5A',
    50: '#697B89',
    60: '#768999',
    70: '#95A8B7',
    80: '#A8BAC8',
    90: '#C1D1DC',
    95: '#DEEAF2',
    99: '#F5FAFD',
    100: '#FFFFFF',
  },
};

export interface MaterialColorScheme {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  surface: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  onSurface: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
}

export const SCRIPTIO_LIGHT_SCHEME: MaterialColorScheme = {
  primary: '#006884',
  onPrimary: '#FFFFFF',
  primaryContainer: '#51DCFF',
  onPrimaryContainer: '#001F29',
  secondary: '#006780',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#CBEAF5',
  onSecondaryContainer: '#002B38',
  tertiary: '#5A49CE',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#E5E0FF',
  onTertiaryContainer: '#1B0D6B',
  surface: '#F5FAFD',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#EDF5FA',
  surfaceContainer: '#E5EFF6',
  surfaceContainerHigh: '#DCE9F2',
  surfaceContainerHighest: '#D2E2ED',
  onSurface: '#101C24',
  onSurfaceVariant: '#3D4E5A',
  outline: '#697B89',
  outlineVariant: '#C1D1DC',
};

export const SCRIPTIO_DARK_SCHEME: MaterialColorScheme = {
  primary: '#51DCFF',
  onPrimary: '#002C39',
  primaryContainer: '#004D62',
  onPrimaryContainer: '#C4F1FF',
  secondary: '#7CD2EA',
  onSecondary: '#003544',
  secondaryContainer: '#004E62',
  onSecondaryContainer: '#BCEBFF',
  tertiary: '#C5BDFF',
  onTertiary: '#2A1B86',
  tertiaryContainer: '#4133A5',
  onTertiaryContainer: '#E6E1FF',
  surface: '#0F161D',
  surfaceContainerLowest: '#0A1016',
  surfaceContainerLow: '#151E27',
  surfaceContainer: '#1A242F',
  surfaceContainerHigh: '#222E3B',
  surfaceContainerHighest: '#2B3948',
  onSurface: '#E1ECF4',
  onSurfaceVariant: '#A8BAC8',
  outline: '#768999',
  outlineVariant: '#2D3B4A',
};

export const SCRIPTIO_THEME = {
  seeds: SCRIPTIO_SEED_COLORS,
  palettes: SCRIPTIO_TONAL_PALETTES,
  light: SCRIPTIO_LIGHT_SCHEME,
  dark: SCRIPTIO_DARK_SCHEME,
} as const;
