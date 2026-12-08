import { Check, ChevronDown, Moon, Palette, Sun, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  CUSTOM_THEMES,
  CUSTOM_THEMES_BY_ID,
  THEME_CATEGORIES,
} from '../themes/palettes';
import type { CustomThemeId, ThemeMode, ThemeSelection } from '../themes/types';

interface ThemeSelectorProps {
  selection: ThemeSelection;
  onChange: (next: ThemeSelection) => void;
}

export function ThemeSelector({ selection, onChange }: ThemeSelectorProps) {
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeCustomTheme = CUSTOM_THEMES_BY_ID[selection.customThemeId];

  useEffect(() => {
    if (!isPanelOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsPanelOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsPanelOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPanelOpen]);

  const handleModeSelect = (mode: ThemeMode) => {
    if (mode === 'custom') {
      if (selection.mode !== 'custom') {
        onChange({ ...selection, mode: 'custom' });
        setIsPanelOpen(true);
      } else {
        setIsPanelOpen((open) => !open);
      }
      return;
    }

    onChange({ ...selection, mode });
    setIsPanelOpen(false);
  };

  const handlePaletteSelect = (customThemeId: CustomThemeId) => {
    onChange({ mode: 'custom', customThemeId });
  };

  return (
    <div ref={containerRef} className="relative flex flex-col items-start sm:items-end">
      <div
        role="group"
        aria-label="Theme mode"
        className="inline-flex items-center gap-0.5 rounded-lg p-1"
        style={{
          backgroundColor: 'var(--theme-surface-elevated)',
          border: '1px solid var(--theme-border)',
        }}
      >
        <button
          type="button"
          onClick={() => handleModeSelect('light')}
          aria-pressed={selection.mode === 'light'}
          className="theme-focus inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors"
          style={
            selection.mode === 'light'
              ? {
                  backgroundColor: 'var(--theme-surface)',
                  color: 'var(--theme-text-primary)',
                  boxShadow: 'var(--theme-shadow-sm)',
                }
              : {
                  color: 'var(--theme-text-secondary)',
                }
          }
        >
          <Sun className="h-3.5 w-3.5" />
          <span>Light</span>
        </button>

        <button
          type="button"
          onClick={() => handleModeSelect('dark')}
          aria-pressed={selection.mode === 'dark'}
          className="theme-focus inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors"
          style={
            selection.mode === 'dark'
              ? {
                  backgroundColor: 'var(--theme-surface)',
                  color: 'var(--theme-text-primary)',
                  boxShadow: 'var(--theme-shadow-sm)',
                }
              : {
                  color: 'var(--theme-text-secondary)',
                }
          }
        >
          <Moon className="h-3.5 w-3.5" />
          <span>Dark</span>
        </button>

        <button
          type="button"
          onClick={() => handleModeSelect('custom')}
          aria-pressed={selection.mode === 'custom'}
          aria-expanded={isPanelOpen}
          aria-controls="custom-theme-panel"
          className="theme-focus inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors"
          style={
            selection.mode === 'custom'
              ? {
                  backgroundColor: 'var(--theme-surface)',
                  color: 'var(--theme-text-primary)',
                  boxShadow: 'var(--theme-shadow-sm)',
                }
              : {
                  color: 'var(--theme-text-secondary)',
                }
          }
        >
          <Palette className="h-3.5 w-3.5" />
          <span>Custom</span>
          <ChevronDown
            className={`h-3 w-3 transition-transform duration-150 ${
              isPanelOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {selection.mode === 'custom' && (
        <button
          type="button"
          onClick={() => setIsPanelOpen((open) => !open)}
          data-testid="active-custom-theme-chip"
          className="theme-focus mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors"
          style={{
            backgroundColor: 'var(--theme-accent-soft)',
            color: 'var(--theme-accent-soft-text)',
            border: '1px solid var(--theme-border)',
          }}
        >
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{
              backgroundColor: activeCustomTheme.tokens.accent,
              border: '1px solid rgba(128, 128, 128, 0.35)',
            }}
          />
          <span>{activeCustomTheme.name}</span>
          <span style={{ color: 'var(--theme-text-muted)' }}>·</span>
          <span>Change</span>
        </button>
      )}

      {isPanelOpen && (
        <div
          id="custom-theme-panel"
          role="dialog"
          aria-label="Custom color themes"
          data-testid="custom-theme-panel"
          className="themed-scroll absolute top-full left-0 z-40 mt-2 max-h-[72vh] w-[min(92vw,34rem)] overflow-y-auto rounded-xl p-4 sm:right-0 sm:left-auto"
          style={{
            backgroundColor: 'var(--theme-surface)',
            border: '1px solid var(--theme-border-strong)',
            boxShadow: 'var(--theme-shadow-lg)',
          }}
        >
          <div
            className="mb-3 flex items-center justify-between border-b pb-2.5"
            style={{ borderColor: 'var(--theme-border)' }}
          >
            <div>
              <h2
                className="text-sm font-semibold"
                style={{ color: 'var(--theme-text-primary)' }}
              >
                Custom Color Palettes
              </h2>
              <p
                className="text-xs"
                style={{ color: 'var(--theme-text-secondary)' }}
              >
                Active: {activeCustomTheme.name} ({activeCustomTheme.category})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsPanelOpen(false)}
              aria-label="Close theme panel"
              className="theme-btn-subtle theme-focus flex h-7 w-7 items-center justify-center rounded-md"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-4">
            {THEME_CATEGORIES.map((category) => {
              const items = CUSTOM_THEMES.filter(
                (theme) => theme.category === category
              );

              return (
                <div key={category}>
                  <h3
                    className="mb-2 text-[11px] font-semibold tracking-wider uppercase"
                    style={{ color: 'var(--theme-text-muted)' }}
                  >
                    {category}
                  </h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {items.map((theme) => {
                      const isSelected =
                        selection.mode === 'custom' &&
                        selection.customThemeId === theme.id;

                      return (
                        <button
                          key={theme.id}
                          type="button"
                          data-testid={`palette-${theme.id}`}
                          aria-pressed={isSelected}
                          onClick={() => handlePaletteSelect(theme.id)}
                          className="theme-focus flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors"
                          style={{
                            backgroundColor: isSelected
                              ? 'var(--theme-accent-soft)'
                              : 'var(--theme-bg-secondary)',
                            border: isSelected
                              ? '1.5px solid var(--theme-accent)'
                              : '1px solid var(--theme-border)',
                            color: isSelected
                              ? 'var(--theme-accent-soft-text)'
                              : 'var(--theme-text-primary)',
                          }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex items-center gap-1">
                              {theme.swatches.map((hex, idx) => (
                                <span
                                  key={idx}
                                  className="h-3 w-3 rounded-full"
                                  style={{
                                    backgroundColor: hex,
                                    border: '1px solid rgba(128, 128, 128, 0.35)',
                                  }}
                                />
                              ))}
                            </div>
                            <span className="block truncate text-xs font-medium">
                              {theme.name}
                            </span>
                          </div>

                          {isSelected && (
                            <Check
                              className="h-3.5 w-3.5 shrink-0"
                              style={{ color: 'var(--theme-accent-soft-text)' }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
