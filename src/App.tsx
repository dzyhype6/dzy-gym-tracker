import { useStore } from './store/AppStore.tsx';
import { useTheme } from './hooks.ts';
import { hrefFor, useRoute, type Route } from './router.tsx';
import {
  ChartIcon,
  DumbbellIcon,
  HistoryIcon,
  ListIcon,
  SettingsIcon,
} from './components/Icons.tsx';
import { TodayPage } from './routes/Today.tsx';
import { HistoryPage } from './routes/History.tsx';
import { WorkoutDetailPage } from './routes/WorkoutDetail.tsx';
import { ExercisesPage } from './routes/Exercises.tsx';
import { ExerciseDetailPage } from './routes/ExerciseDetail.tsx';
import { RoutinesPage } from './routes/Routines.tsx';
import { RoutineEditorPage } from './routes/RoutineEditor.tsx';
import { ProgressPage } from './routes/Progress.tsx';
import { BodyPage } from './routes/Body.tsx';
import { SettingsPage } from './routes/Settings.tsx';

const NAV_ITEMS = [
  { route: { name: 'today' } as Route, label: 'Today', Icon: DumbbellIcon },
  { route: { name: 'history' } as Route, label: 'History', Icon: HistoryIcon },
  { route: { name: 'exercises' } as Route, label: 'Exercises', Icon: ListIcon },
  { route: { name: 'progress' } as Route, label: 'Progress', Icon: ChartIcon },
  { route: { name: 'settings' } as Route, label: 'Settings', Icon: SettingsIcon },
];

/** Which nav tab lights up for the current route. */
function navGroupFor(route: Route): string {
  switch (route.name) {
    case 'workout':
      return 'history';
    case 'exercise':
      return 'exercises';
    case 'routines':
    case 'routine':
      return 'today';
    case 'body':
      return 'progress';
    default:
      return route.name;
  }
}

function Nav({ route, hasActiveWorkout }: { route: Route; hasActiveWorkout: boolean }) {
  const group = navGroupFor(route);

  return (
    <nav className="nav" aria-label="Main">
      <div className="nav__brand">
        <DumbbellIcon width={22} height={22} />
        <span>dzy gym</span>
      </div>
      {NAV_ITEMS.map(({ route: target, label, Icon }) => {
        const isCurrent = navGroupFor(target) === group;
        return (
          <a
            key={label}
            className="nav__item"
            href={hrefFor(target)}
            aria-current={isCurrent ? 'page' : undefined}
          >
            <Icon className="nav__icon" />
            <span>{label}</span>
            {target.name === 'today' && hasActiveWorkout ? (
              <>
                <span className="nav__badge" />
                <span className="sr-only">Workout in progress</span>
              </>
            ) : null}
          </a>
        );
      })}
    </nav>
  );
}

function CurrentPage({ route }: { route: Route }) {
  switch (route.name) {
    case 'today':
      return <TodayPage />;
    case 'history':
      return <HistoryPage />;
    case 'workout':
      return <WorkoutDetailPage workoutId={route.workoutId} />;
    case 'exercises':
      return <ExercisesPage />;
    case 'exercise':
      return <ExerciseDetailPage exerciseId={route.exerciseId} />;
    case 'routines':
      return <RoutinesPage />;
    case 'routine':
      return <RoutineEditorPage routineId={route.routineId} />;
    case 'progress':
      return <ProgressPage />;
    case 'body':
      return <BodyPage />;
    case 'settings':
      return <SettingsPage />;
  }
}

export function App() {
  const route = useRoute();
  const { ready, error, settings, activeWorkout } = useStore();

  useTheme(settings.theme);

  if (!ready) {
    return (
      <div className="app">
        <main className="app__main">
          <p className="text-muted" style={{ padding: 'var(--sp-8)' }}>
            Loading…
          </p>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div className="app">
        <main className="app__main">
          <div className="card stack">
            <h1 className="card__title">Storage unavailable</h1>
            <p className="text-muted text-sm">{error}</p>
            <p className="text-subtle text-sm">
              This app keeps everything on your device using IndexedDB. Private or incognito
              windows sometimes block it — try a normal window.
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <Nav route={route} hasActiveWorkout={activeWorkout !== undefined} />
      <main className="app__main">
        <CurrentPage route={route} />
      </main>
    </div>
  );
}
