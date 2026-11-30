import { AccentThemeId } from '../types';

export interface AccentModeTokens {
  canvas: string;
  surface: string;
  subtle: string;
  hover: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentHover: string;
  accentOnSolid: string;
  accentSoft: string;
  accentSoftHover: string;
  accentInk: string;
  accentGradientEnd: string;
  accentShadow: string;
  chartStart: string;
  chartEnd: string;
}

export interface AccentThemePreset {
  id: AccentThemeId;
  label: string;
  description: string;
  swatchHex: string;
  swatchSecondaryHex: string;
  light: AccentModeTokens;
  dark: AccentModeTokens;
}

export const ACCENT_THEME_PRESETS: Record<AccentThemeId, AccentThemePreset> = {
  'royal-blue': {
    id: 'royal-blue',
    label: 'آبی سلطنتی',
    description: 'کلاسیک و متمرکز',
    swatchHex: '#315FEA',
    swatchSecondaryHex: '#8580F5',
    light: {
      canvas: '#EEF1F8',
      surface: '#FFFFFF',
      subtle: '#F4F6FC',
      hover: '#E9EEF9',
      border: '#DDE2F0',
      borderStrong: '#C9D1E6',
      accent: '#315FEA',
      accentHover: '#244FD4',
      accentOnSolid: '#FFFFFF',
      accentSoft: '#E9EDFF',
      accentSoftHover: '#DCE3FF',
      accentInk: '#315FEA',
      accentGradientEnd: '#7C78F2',
      accentShadow: 'rgba(49, 95, 234, 0.28)',
      chartStart: '#527BFF',
      chartEnd: '#2B56DF',
    },
    dark: {
      canvas: '#0D1120',
      surface: '#161C31',
      subtle: '#1D2440',
      hover: '#242D4E',
      border: '#283254',
      borderStrong: '#374470',
      accent: '#5A86FF',
      accentHover: '#7097FF',
      accentOnSolid: '#FFFFFF',
      accentSoft: 'rgba(90, 134, 255, 0.16)',
      accentSoftHover: 'rgba(90, 134, 255, 0.24)',
      accentInk: '#8CA8FF',
      accentGradientEnd: '#9894FF',
      accentShadow: 'rgba(90, 134, 255, 0.34)',
      chartStart: '#7298FF',
      chartEnd: '#4A73EE',
    },
  },
  emerald: {
    id: 'emerald',
    label: 'سبز زمردی',
    description: 'آرامش و توازن',
    swatchHex: '#0E9F6E',
    swatchSecondaryHex: '#34C48F',
    light: {
      canvas: '#EDF3F1',
      surface: '#FFFFFF',
      subtle: '#F2F7F5',
      hover: '#E6F1EC',
      border: '#D7E5DF',
      borderStrong: '#BFD5CC',
      accent: '#0E9F6E',
      accentHover: '#0A845B',
      accentOnSolid: '#FFFFFF',
      accentSoft: '#E5F6EF',
      accentSoftHover: '#D3EFE4',
      accentInk: '#0B7D56',
      accentGradientEnd: '#2BB896',
      accentShadow: 'rgba(14, 159, 110, 0.25)',
      chartStart: '#26BD8A',
      chartEnd: '#0D8E62',
    },
    dark: {
      canvas: '#0B1312',
      surface: '#121E1C',
      subtle: '#182825',
      hover: '#1F332F',
      border: '#233A35',
      borderStrong: '#305049',
      accent: '#28BA88',
      accentHover: '#3ACB99',
      accentOnSolid: '#FFFFFF',
      accentSoft: 'rgba(40, 186, 136, 0.16)',
      accentSoftHover: 'rgba(40, 186, 136, 0.24)',
      accentInk: '#5AD8AD',
      accentGradientEnd: '#4CD2B3',
      accentShadow: 'rgba(40, 186, 136, 0.3)',
      chartStart: '#44CFA0',
      chartEnd: '#1E9A70',
    },
  },
  amber: {
    id: 'amber',
    label: 'کهربایی گرم',
    description: 'انرژی ملایم و گرم',
    swatchHex: '#A35805',
    swatchSecondaryHex: '#CC7814',
    light: {
      canvas: '#F4F0E8',
      surface: '#FFFFFF',
      subtle: '#F9F4EC',
      hover: '#F2E9DA',
      border: '#E6DDD0',
      borderStrong: '#D4C6B2',
      accent: '#A35805',
      accentHover: '#8A4804',
      accentOnSolid: '#FFFFFF',
      accentSoft: '#FAEBD4',
      accentSoftHover: '#F4DCB5',
      accentInk: '#874603',
      accentGradientEnd: '#C87310',
      accentShadow: 'rgba(163, 88, 5, 0.28)',
      chartStart: '#CA7612',
      chartEnd: '#985004',
    },
    dark: {
      canvas: '#14100C',
      surface: '#1E1813',
      subtle: '#282019',
      hover: '#33281F',
      border: '#382D23',
      borderStrong: '#4D3E30',
      accent: '#DE9537',
      accentHover: '#EAA64D',
      accentOnSolid: '#1A140B',
      accentSoft: 'rgba(222, 149, 55, 0.16)',
      accentSoftHover: 'rgba(222, 149, 55, 0.24)',
      accentInk: '#F0B667',
      accentGradientEnd: '#F0B25A',
      accentShadow: 'rgba(222, 149, 55, 0.3)',
      chartStart: '#EEAC52',
      chartEnd: '#C47B1E',
    },
  },
  crimson: {
    id: 'crimson',
    label: 'یاقوتی رز',
    description: 'پرطراوت و شاخص',
    swatchHex: '#C93B5B',
    swatchSecondaryHex: '#E26681',
    light: {
      canvas: '#F5EFF2',
      surface: '#FFFFFF',
      subtle: '#FAF2F5',
      hover: '#F4E5EB',
      border: '#E9DAE0',
      borderStrong: '#D9C2CB',
      accent: '#C93B5B',
      accentHover: '#AD2D4A',
      accentOnSolid: '#FFFFFF',
      accentSoft: '#FCECF0',
      accentSoftHover: '#F8D8E0',
      accentInk: '#AE2C49',
      accentGradientEnd: '#E16582',
      accentShadow: 'rgba(201, 59, 91, 0.25)',
      chartStart: '#E25E7C',
      chartEnd: '#B8304F',
    },
    dark: {
      canvas: '#150E12',
      surface: '#20151B',
      subtle: '#2B1C24',
      hover: '#36232D',
      border: '#3C2733',
      borderStrong: '#523546',
      accent: '#E25B78',
      accentHover: '#ED708B',
      accentOnSolid: '#FFFFFF',
      accentSoft: 'rgba(226, 91, 120, 0.16)',
      accentSoftHover: 'rgba(226, 91, 120, 0.24)',
      accentInk: '#F38CA2',
      accentGradientEnd: '#F07D96',
      accentShadow: 'rgba(226, 91, 120, 0.3)',
      chartStart: '#EF738E',
      chartEnd: '#C6425F',
    },
  },
};

export const ACCENT_THEME_LIST: AccentThemePreset[] = [
  ACCENT_THEME_PRESETS['royal-blue'],
  ACCENT_THEME_PRESETS.emerald,
  ACCENT_THEME_PRESETS.amber,
  ACCENT_THEME_PRESETS.crimson,
];

export function applyAccentThemeTokens(
  accentId: AccentThemeId,
  mode: 'light' | 'dark'
): void {
  if (typeof document === 'undefined') return;
  const preset = ACCENT_THEME_PRESETS[accentId] ?? ACCENT_THEME_PRESETS['royal-blue'];
  const t = mode === 'dark' ? preset.dark : preset.light;
  const root = document.documentElement;

  root.dataset.accent = preset.id;
  root.style.setProperty('--bg-canvas', t.canvas);
  root.style.setProperty('--bg-surface', t.surface);
  root.style.setProperty('--bg-subtle', t.subtle);
  root.style.setProperty('--bg-hover', t.hover);
  root.style.setProperty('--border-hairline', t.border);
  root.style.setProperty('--border-strong', t.borderStrong);
  root.style.setProperty('--accent', t.accent);
  root.style.setProperty('--accent-hover', t.accentHover);
  root.style.setProperty('--accent-on-solid', t.accentOnSolid);
  root.style.setProperty('--accent-soft', t.accentSoft);
  root.style.setProperty('--accent-soft-hover', t.accentSoftHover);
  root.style.setProperty('--accent-ink', t.accentInk);
  root.style.setProperty('--accent-gradient-end', t.accentGradientEnd);
  root.style.setProperty('--accent-shadow', t.accentShadow);
  root.style.setProperty('--chart-accent-start', t.chartStart);
  root.style.setProperty('--chart-accent-end', t.chartEnd);

  root.style.colorScheme = mode;
  root.style.backgroundColor = t.canvas;
  if (document.body) {
    document.body.style.backgroundColor = t.canvas;
  }

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', t.canvas);
  }
}
