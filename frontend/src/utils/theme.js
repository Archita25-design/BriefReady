export const THEME_STORAGE_KEY = "briefready_theme_v1";

/**
 * Always defaults to "light", regardless of device prefers-color-scheme.
 * Stored separately from workspace data so "Start over / delete all" never resets it.
 */
export function normalizeTheme(value) {
  return value === "dark" ? "dark" : "light";
}

export function loadTheme(storage) {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
    if (!store) return "light";
    return normalizeTheme(store.getItem(THEME_STORAGE_KEY));
  } catch {
    return "light";
  }
}

export function saveTheme(theme, storage) {
  const normalized = normalizeTheme(theme);
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
    if (store) {
      store.setItem(THEME_STORAGE_KEY, normalized);
    }
  } catch {
    // Ignore storage errors gracefully
  }
  return normalized;
}

export function applyTheme(theme) {
  const normalized = normalizeTheme(theme);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = normalized;
    document.documentElement.style.colorScheme = normalized;
  }
  return normalized;
}
