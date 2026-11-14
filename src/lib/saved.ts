"use client";

import { useCallback, useSyncExternalStore } from "react";

// The site's old name (RUEasy) stays in these keys, so rentals people already saved survive the rename.
const KEY = "rueasy:saved";
const EVENT = "rueasy:saved-change";
const EMPTY: string[] = [];

let cache: { raw: string | null; ids: string[] } = { raw: null, ids: EMPTY };

function read(): string[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw !== cache.raw) {
    try {
      const parsed = raw ? JSON.parse(raw) : [];
      cache = { raw, ids: Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : EMPTY };
    } catch {
      cache = { raw, ids: EMPTY };
    }
  }
  return cache.ids;
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

const noopSubscribe = () => () => {};

export function useSaved() {
  const ids = useSyncExternalStore(subscribe, read, () => EMPTY);

  const toggle = useCallback((id: string) => {
    const current = read();
    const next = current.includes(id) ? current.filter((x) => x !== id) : [id, ...current];
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Private mode / blocked storage — saving just won't persist.
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  // False during SSR/hydration, when saved ids aren't readable yet.
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);

  return { ids, ready, isSaved: (id: string) => ids.includes(id), toggle };
}
