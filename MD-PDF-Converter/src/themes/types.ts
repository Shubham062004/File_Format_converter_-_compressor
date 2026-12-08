export type ThemeMode = 'light' | 'dark' | 'custom';

export type ThemeCategory =
  | 'Nature'
  | 'Earth'
  | 'Ocean'
  | 'Warm'
  | 'Cool'
  | 'Neutral';

export type CustomThemeId =
  // Nature
  | 'forest-green'
  | 'sage-green'
  | 'olive'
  | 'moss-green'
  | 'mint'
  | 'emerald'
  // Earth
  | 'terracotta'
  | 'clay'
  | 'sand'
  | 'desert'
  | 'mocha'
  | 'coffee'
  // Ocean
  | 'ocean-blue'
  | 'sky-blue'
  | 'deep-sea'
  | 'teal'
  | 'aqua'
  // Warm
  | 'sunset'
  | 'peach'
  | 'coral'
  | 'amber'
  | 'golden'
  // Cool
  | 'lavender'
  | 'lilac'
  | 'plum'
  | 'slate'
  | 'graphite'
  // Neutral
  | 'ivory'
  | 'cream'
  | 'beige'
  | 'stone'
  | 'warm-gray'
  | 'charcoal';

export interface ThemeSelection {
  mode: ThemeMode;
  customThemeId: CustomThemeId;
}

export interface ThemeTokens {
  colorScheme: 'light' | 'dark';
  bgPrimary: string;
  bgSecondary: string;
  surface: string;
  surfaceElevated: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentText: string;
  accentSoft: string;
  accentSoftText: string;
  border: string;
  borderStrong: string;
  inputBg: string;
  buttonSecondaryBg: string;
  buttonSecondaryHover: string;
  buttonSecondaryText: string;
  focusRing: string;
  shadowSm: string;
  shadowLg: string;
  scrollbarThumb: string;
  scrollbarThumbHover: string;
  dangerBg: string;
  dangerBorder: string;
  dangerText: string;
  dangerHoverBg: string;
  warningBg: string;
  warningBorder: string;
  warningText: string;
  successBg: string;
  successBorder: string;
  successText: string;
  successButtonBg: string;
  successButtonHover: string;
  successButtonText: string;
  previewBg: string;
  previewCodeBg: string;
  previewCodeBorder: string;
  previewQuoteBg: string;
  previewQuoteBorder: string;
  previewTableHeaderBg: string;
  previewTableStripeBg: string;
  previewLink: string;
}

export interface CustomThemeDefinition {
  id: CustomThemeId;
  name: string;
  category: ThemeCategory;
  swatches: [string, string, string];
  tokens: ThemeTokens;
}
