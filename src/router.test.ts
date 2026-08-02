import { describe, expect, it } from 'vitest';
import { hrefFor, parseHash } from './router.tsx';

describe('parseHash', () => {
  it('defaults to Today for empty or unknown hashes', () => {
    expect(parseHash('')).toEqual({ name: 'today' });
    expect(parseHash('#/')).toEqual({ name: 'today' });
    expect(parseHash('#/nonsense')).toEqual({ name: 'today' });
  });

  it('parses simple routes with or without a leading slash', () => {
    expect(parseHash('#/history')).toEqual({ name: 'history' });
    expect(parseHash('#progress')).toEqual({ name: 'progress' });
    expect(parseHash('#/settings')).toEqual({ name: 'settings' });
  });

  it('parses parameterised routes', () => {
    expect(parseHash('#/workout/w-123')).toEqual({ name: 'workout', workoutId: 'w-123' });
    expect(parseHash('#/exercise/seed-bench-press')).toEqual({
      name: 'exercise',
      exerciseId: 'seed-bench-press',
    });
  });

  it('falls back to the list route when the id is missing', () => {
    expect(parseHash('#/workout')).toEqual({ name: 'history' });
    expect(parseHash('#/exercise/')).toEqual({ name: 'exercises' });
  });

  it('ignores a query string', () => {
    expect(parseHash('#/history?from=nav')).toEqual({ name: 'history' });
  });
});

describe('hrefFor', () => {
  it('round-trips every route through parseHash', () => {
    const routes = [
      { name: 'today' },
      { name: 'history' },
      { name: 'exercises' },
      { name: 'routines' },
      { name: 'progress' },
      { name: 'body' },
      { name: 'settings' },
      { name: 'workout', workoutId: 'w1' },
      { name: 'exercise', exerciseId: 'e1' },
      { name: 'routine', routineId: 'r1' },
    ] as const;

    for (const route of routes) {
      expect(parseHash(hrefFor(route))).toEqual(route);
    }
  });
});
