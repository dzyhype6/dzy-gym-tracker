import { useCallback, useEffect, useState } from 'react';

/**
 * Hash routing rather than a history router: the app is a static PWA that may be
 * served from a subpath (GitHub Pages), and hash URLs work there without any
 * server rewrite rules.
 */

export type Route =
  | { name: 'today' }
  | { name: 'history' }
  | { name: 'workout'; workoutId: string }
  | { name: 'exercises' }
  | { name: 'exercise'; exerciseId: string }
  | { name: 'routines' }
  | { name: 'routine'; routineId: string }
  | { name: 'progress' }
  | { name: 'body' }
  | { name: 'settings' };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').split('?')[0] ?? '';
  const [head, param] = path.split('/');

  switch (head) {
    case 'history':
      return { name: 'history' };
    case 'workout':
      return param ? { name: 'workout', workoutId: param } : { name: 'history' };
    case 'exercises':
      return { name: 'exercises' };
    case 'exercise':
      return param ? { name: 'exercise', exerciseId: param } : { name: 'exercises' };
    case 'routines':
      return { name: 'routines' };
    case 'routine':
      return param ? { name: 'routine', routineId: param } : { name: 'routines' };
    case 'progress':
      return { name: 'progress' };
    case 'body':
      return { name: 'body' };
    case 'settings':
      return { name: 'settings' };
    default:
      return { name: 'today' };
  }
}

export function hrefFor(route: Route): string {
  switch (route.name) {
    case 'workout':
      return `#/workout/${route.workoutId}`;
    case 'exercise':
      return `#/exercise/${route.exerciseId}`;
    case 'routine':
      return `#/routine/${route.routineId}`;
    case 'today':
      return '#/';
    default:
      return `#/${route.name}`;
  }
}

export function navigate(route: Route): void {
  window.location.hash = hrefFor(route);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));

  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}

/** Sends the user back, falling back to a route when there's no history entry. */
export function useGoBack(fallback: Route) {
  return useCallback(() => {
    if (window.history.length > 1) window.history.back();
    else navigate(fallback);
  }, [fallback]);
}
