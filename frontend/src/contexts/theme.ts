export const THEMES = ['light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

/** localStorage key — must match the boot script in index.html. */
export const THEME_STORAGE_KEY = 'nb.theme';
