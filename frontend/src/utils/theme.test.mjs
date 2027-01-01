import assert from "node:assert/strict";
import test from "node:test";
import { clearWorkspaceState } from "./storage.js";
import { loadTheme, normalizeTheme, saveTheme, THEME_STORAGE_KEY } from "./theme.js";

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

test("defaults to light regardless of missing or unknown stored values", () => {
  assert.equal(normalizeTheme(null), "light");
  assert.equal(normalizeTheme(undefined), "light");
  assert.equal(normalizeTheme("system"), "light");
  assert.equal(normalizeTheme("dark"), "dark");
  assert.equal(loadTheme(makeMemoryStorage()), "light");
  assert.equal(loadTheme(makeMemoryStorage({ [THEME_STORAGE_KEY]: "invalid" })), "light");
});

test("persists and restores light/dark choice under separate key", () => {
  const store = makeMemoryStorage();
  saveTheme("dark", store);
  assert.equal(loadTheme(store), "dark");
  saveTheme("light", store);
  assert.equal(loadTheme(store), "light");
});

test("Start over (clearWorkspaceState) does not clear theme preference", () => {
  const store = makeMemoryStorage({
    briefready_state_v1: JSON.stringify({ requestText: "Bakery site" }),
    [THEME_STORAGE_KEY]: "dark",
  });
  const prevWindow = globalThis.window;
  globalThis.window = { localStorage: store };
  try {
    clearWorkspaceState();
    assert.equal(store.getItem("briefready_state_v1"), null);
    assert.equal(store.getItem(THEME_STORAGE_KEY), "dark");
  } finally {
    globalThis.window = prevWindow;
  }
});
