import { useEffect, useState } from 'react';
import type { ThemePreference } from './db/schema.ts';

/** Applies the theme preference to <html>, following the OS when set to system. */
export function useTheme(preference: ThemePreference): void {
  useEffect(() => {
    const root = document.documentElement;

    if (preference !== 'system') {
      root.dataset.theme = preference;
      return;
    }

    const query = window.matchMedia('(prefers-color-scheme: light)');
    const apply = () => {
      root.dataset.theme = query.matches ? 'light' : 'dark';
    };
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [preference]);
}

/** Re-renders on an interval so elapsed-time displays stay live. */
export function useTicker(intervalMs = 1000, enabled = true): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs, enabled]);

  return now;
}

/** Debounces a rapidly changing value, e.g. a search box. */
export function useDebounced<T>(value: T, delayMs = 200): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(id);
  }, [value, delayMs]);

  return debounced;
}

/**
 * Warns before closing the tab while a workout is unfinished. Browsers show
 * their own generic wording; the returnValue assignment is what triggers it.
 */
export function useUnloadWarning(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [enabled]);
}
