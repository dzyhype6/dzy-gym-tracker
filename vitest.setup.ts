import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

// jsdom implements neither of these, and the app calls both on mount.
if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

// jsdom ships scrollTo as a stub that throws "Not implemented" and floods the
// output on every hash change, so replace it outright rather than conditionally.
window.scrollTo = (() => {}) as typeof window.scrollTo;
