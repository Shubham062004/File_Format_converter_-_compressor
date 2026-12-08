import {
  CUSTOM_THEMES_BY_ID,
  DARK_THEME_TOKENS,
  LIGHT_THEME_TOKENS,
} from './palettes';
import type { CustomThemeId, ThemeMode, ThemeSelection, ThemeTokens } from './types';

const STORAGE_KEY = 'md-pdf-theme-selection';

export const DEFAULT_THEME_SELECTION: ThemeSelection = {
  mode: 'light',
  customThemeId: 'forest-green',
};

const CSS_VAR_MAP: Array<[keyof Omit<ThemeTokens, 'colorScheme'>, string]> = [
  ['bgPrimary', '--theme-bg-primary'],
  ['bgSecondary', '--theme-bg-secondary'],
  ['surface', '--theme-surface'],
  ['surfaceElevated', '--theme-surface-elevated'],
  ['textPrimary', '--theme-text-primary'],
  ['textSecondary', '--theme-text-secondary'],
  ['textMuted', '--theme-text-muted'],
  ['accent', '--theme-accent'],
  ['accentHover', '--theme-accent-hover'],
  ['accentText', '--theme-accent-text'],
  ['accentSoft', '--theme-accent-soft'],
  ['accentSoftText', '--theme-accent-soft-text'],
  ['border', '--theme-border'],
  ['borderStrong', '--theme-border-strong'],
  ['inputBg', '--theme-input-bg'],
  ['buttonSecondaryBg', '--theme-btn-secondary-bg'],
  ['buttonSecondaryHover', '--theme-btn-secondary-hover'],
  ['buttonSecondaryText', '--theme-btn-secondary-text'],
  ['focusRing', '--theme-focus-ring'],
  ['shadowSm', '--theme-shadow-sm'],
  ['shadowLg', '--theme-shadow-lg'],
  ['scrollbarThumb', '--theme-scrollbar-thumb'],
  ['scrollbarThumbHover', '--theme-scrollbar-thumb-hover'],
  ['dangerBg', '--theme-danger-bg'],
  ['dangerBorder', '--theme-danger-border'],
  ['dangerText', '--theme-danger-text'],
  ['dangerHoverBg', '--theme-danger-hover-bg'],
  ['warningBg', '--theme-warning-bg'],
  ['warningBorder', '--theme-warning-border'],
  ['warningText', '--theme-warning-text'],
  ['successBg', '--theme-success-bg'],
  ['successBorder', '--theme-success-border'],
  ['successText', '--theme-success-text'],
  ['successButtonBg', '--theme-success-button-bg'],
  ['successButtonHover', '--theme-success-button-hover'],
  ['successButtonText', '--theme-success-button-text'],
  ['previewBg', '--theme-preview-bg'],
  ['previewCodeBg', '--theme-preview-code-bg'],
  ['previewCodeBorder', '--theme-preview-code-border'],
  ['previewQuoteBg', '--theme-preview-quote-bg'],
  ['previewQuoteBorder', '--theme-preview-quote-border'],
  ['previewTableHeaderBg', '--theme-preview-table-header-bg'],
  ['previewTableStripeBg', '--theme-preview-table-stripe-bg'],
  ['previewLink', '--theme-preview-link'],
];

function isValidMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'custom';
}

function isValidCustomThemeId(value: unknown): value is CustomThemeId {
  return typeof value === 'string' && value in CUSTOM_THEMES_BY_ID;
}

export function resolveThemeTokens(selection: ThemeSelection): ThemeTokens {
  if (selection.mode === 'light') return LIGHT_THEME_TOKENS;
  if (selection.mode === 'dark') return DARK_THEME_TOKENS;
  return (
    CUSTOM_THEMES_BY_ID[selection.customThemeId]?.tokens ??
    CUSTOM_THEMES_BY_ID[DEFAULT_THEME_SELECTION.customThemeId].tokens
  );
}

export function loadSavedThemeSelection(): ThemeSelection {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_SELECTION;
    const parsed = JSON.parse(raw) as Partial<ThemeSelection>;
    return {
      mode: isValidMode(parsed.mode)
        ? parsed.mode
        : DEFAULT_THEME_SELECTION.mode,
      customThemeId: isValidCustomThemeId(parsed.customThemeId)
        ? parsed.customThemeId
        : DEFAULT_THEME_SELECTION.customThemeId,
    };
  } catch {
    return DEFAULT_THEME_SELECTION;
  }
}

export function saveThemeSelection(selection: ThemeSelection): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(selection));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function applyThemeToDocument(selection: ThemeSelection): ThemeTokens {
  const tokens = resolveThemeTokens(selection);
  const root = document.documentElement;

  for (const [tokenKey, cssVar] of CSS_VAR_MAP) {
    root.style.setProperty(cssVar, tokens[tokenKey]);
  }

  root.style.colorScheme = tokens.colorScheme;
  root.dataset.themeMode = selection.mode;
  if (selection.mode === 'custom') {
    root.dataset.customTheme = selection.customThemeId;
  } else {
    delete root.dataset.customTheme;
  }

  return tokens;
}
