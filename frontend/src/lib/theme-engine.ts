/**
 * Theme Engine — Applies tenant-level theming via CSS custom properties.
 * Reads theme_config from tenant API and applies colors dynamically.
 * ISOLATED MODULE — Does NOT modify existing CSS files.
 */

export interface ThemeConfig {
  primaryColor?: string;    // e.g., "#7c3aed"
  accentColor?: string;     // e.g., "#ec4899"
  bgPrimary?: string;       // e.g., "#0a0a1a"
  bgSecondary?: string;     // e.g., "#111827"
  fontFamily?: string;      // e.g., "Inter"
  borderRadius?: string;    // e.g., "16px"
  mode?: "dark" | "light";
}

const DEFAULT_THEME: ThemeConfig = {
  primaryColor: "#7c3aed",
  accentColor: "#ec4899",
  bgPrimary: "#0a0a1a",
  bgSecondary: "#111827",
  fontFamily: "Inter",
  borderRadius: "16px",
  mode: "dark",
};

/**
 * Apply theme to the document root as CSS custom properties.
 */
export function applyTheme(config?: Partial<ThemeConfig>): void {
  const theme = { ...DEFAULT_THEME, ...config };
  const root = document.documentElement;

  root.style.setProperty("--theme-primary", theme.primaryColor!);
  root.style.setProperty("--theme-accent", theme.accentColor!);
  root.style.setProperty("--theme-bg-primary", theme.bgPrimary!);
  root.style.setProperty("--theme-bg-secondary", theme.bgSecondary!);
  root.style.setProperty("--theme-font", theme.fontFamily!);
  root.style.setProperty("--theme-radius", theme.borderRadius!);

  // Apply font family to body
  document.body.style.fontFamily = `${theme.fontFamily}, system-ui, sans-serif`;
}

/**
 * Generate a gradient string from primary and accent colors.
 */
export function getThemeGradient(config?: Partial<ThemeConfig>): string {
  const theme = { ...DEFAULT_THEME, ...config };
  return `linear-gradient(135deg, ${theme.primaryColor}, ${theme.accentColor})`;
}

/**
 * Parse theme_config JSONB from tenant API response.
 */
export function parseThemeConfig(raw: any): ThemeConfig | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  return {
    primaryColor: raw.primary_color || raw.primaryColor,
    accentColor: raw.accent_color || raw.accentColor,
    bgPrimary: raw.bg_primary || raw.bgPrimary,
    bgSecondary: raw.bg_secondary || raw.bgSecondary,
    fontFamily: raw.font_family || raw.fontFamily,
    borderRadius: raw.border_radius || raw.borderRadius,
    mode: raw.mode,
  };
}
