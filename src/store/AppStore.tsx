import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import * as repo from '../db/repo.ts';
import { newId } from '../lib/id.ts';
import { findActiveWorkout } from '../lib/stats.ts';
import {
  DEFAULT_SETTINGS,
  type BodyMetric,
  type Exercise,
  type ID,
  type Routine,
  type RoutineExercise,
  type SetEntry,
  type Settings,
  type Workout,
  type WorkoutExercise,
} from '../db/schema.ts';

interface AppData {
  exercises: Exercise[];
  workouts: Workout[];
  routines: Routine[];
  metrics: BodyMetric[];
  settings: Settings;
}

const EMPTY: AppData = {
  exercises: [],
  workouts: [],
  routines: [],
  metrics: [],
  settings: DEFAULT_SETTINGS,
};

export interface AppStore extends AppData {
  ready: boolean;
  error: string | null;
  activeWorkout: Workout | undefined;
  exerciseById: (id: ID) => Exercise | undefined;
  exerciseName: (id: ID) => string;

  reload: () => Promise<void>;

  // exercises
  createExercise: (
    input: Pick<Exercise, 'name' | 'muscleGroup' | 'equipment'> & { notes?: string },
  ) => Promise<Exercise>;
  updateExercise: (exercise: Exercise) => Promise<void>;
  deleteExercise: (id: ID) => Promise<'deleted' | 'archived'>;

  // workouts
  startWorkout: (options?: { routineId?: ID; title?: string }) => Promise<Workout>;
  updateWorkout: (workout: Workout) => Promise<void>;
  finishWorkout: (id: ID) => Promise<void>;
  discardWorkout: (id: ID) => Promise<void>;
  deleteWorkout: (id: ID) => Promise<void>;
  addExerciseToWorkout: (workoutId: ID, exerciseId: ID) => Promise<void>;
  removeExerciseFromWorkout: (workoutId: ID, entryId: ID) => Promise<void>;
  addSet: (workoutId: ID, entryId: ID, seed?: Partial<SetEntry>) => Promise<void>;
  updateSet: (workoutId: ID, entryId: ID, setId: ID, patch: Partial<SetEntry>) => Promise<void>;
  removeSet: (workoutId: ID, entryId: ID, setId: ID) => Promise<void>;
  reorderWorkoutEntry: (workoutId: ID, entryId: ID, direction: -1 | 1) => Promise<void>;

  // routines
  saveRoutine: (routine: Routine) => Promise<void>;
  createRoutine: (name: string, exercises?: RoutineExercise[]) => Promise<Routine>;
  deleteRoutine: (id: ID) => Promise<void>;

  // metrics
  upsertMetric: (input: Omit<BodyMetric, 'id'> & { id?: ID }) => Promise<void>;
  deleteMetric: (id: ID) => Promise<void>;

  // settings
  updateSettings: (patch: Partial<Settings>) => Promise<void>;

  // data management
  importData: (data: unknown, mode: repo.ImportMode) => Promise<repo.ImportSummary>;
  clearAllData: () => Promise<void>;
}

const StoreContext = createContext<AppStore | null>(null);

export function useStore(): AppStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside <AppStoreProvider>');
  return store;
}

function makeSet(seed: Partial<SetEntry> = {}): SetEntry {
  return {
    id: newId('set-'),
    weightKg: seed.weightKg ?? 0,
    reps: seed.reps ?? 0,
    rpe: seed.rpe,
    isWarmup: seed.isWarmup ?? false,
    completed: false,
  };
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * The authoritative snapshot. React state is a mirror of this, not the other
   * way round: several mutations often fire from one event handler (completing
   * a set commits its weight, its reps, then the checkmark), and they must each
   * build on the previous one. Reading through a `setState` updater would hand
   * all three the same pre-batch value and the last write would win.
   */
  const dataRef = useRef(data);

  /** The only way state is written. Applies synchronously, then publishes. */
  const applyData = useCallback((fn: (prev: AppData) => AppData) => {
    dataRef.current = fn(dataRef.current);
    setData(dataRef.current);
  }, []);

  const load = useCallback(async () => {
    const [exercises, workouts, routines, metrics, settings] = await Promise.all([
      repo.listExercises(),
      repo.listWorkouts(),
      repo.listRoutines(),
      repo.listMetrics(),
      repo.getSettings(),
    ]);
    applyData(() => ({ exercises, workouts, routines, metrics, settings }));
  }, [applyData]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await repo.ensureSeeded();
        if (cancelled) return;
        await load();
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Could not open local storage. Private browsing may block it.',
          );
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  /* --------------------------------------------------------------- helpers */

  /**
   * Persists a workout and patches it into state without a full reload, so
   * set-by-set logging stays responsive.
   */
  const persistWorkout = useCallback(
    async (workout: Workout) => {
      // State first so a mutation queued later in the same tick sees this one;
      // the IndexedDB write follows and is not something the UI waits on.
      applyData((prev) => ({
        ...prev,
        workouts: prev.workouts
          .map((w) => (w.id === workout.id ? workout : w))
          .sort((a, b) => b.startedAt - a.startedAt),
      }));
      await repo.saveWorkout(workout);
    },
    [applyData],
  );

  /** Applies a pure update to the identified workout from the latest state. */
  const mutateWorkout = useCallback(
    async (workoutId: ID, fn: (workout: Workout) => Workout) => {
      const current = dataRef.current.workouts.find((w) => w.id === workoutId);
      if (!current) return;
      await persistWorkout(fn(current));
    },
    [persistWorkout],
  );

  const mutateEntry = useCallback(
    (workoutId: ID, entryId: ID, fn: (entry: WorkoutExercise) => WorkoutExercise) =>
      mutateWorkout(workoutId, (workout) => ({
        ...workout,
        entries: workout.entries.map((e) => (e.id === entryId ? fn(e) : e)),
      })),
    [mutateWorkout],
  );

  /* -------------------------------------------------------------- exercises */

  const createExercise = useCallback<AppStore['createExercise']>(async (input) => {
    const exercise = await repo.createExercise(input);
    applyData((prev) => ({
      ...prev,
      exercises: [...prev.exercises, exercise].sort((a, b) => a.name.localeCompare(b.name)),
    }));
    return exercise;
  }, [applyData]);

  const updateExercise = useCallback<AppStore['updateExercise']>(async (exercise) => {
    await repo.saveExercise(exercise);
    applyData((prev) => ({
      ...prev,
      exercises: prev.exercises
        .map((e) => (e.id === exercise.id ? exercise : e))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }));
  }, [applyData]);

  const deleteExercise = useCallback<AppStore['deleteExercise']>(async (id) => {
    const outcome = await repo.deleteExercise(id);
    applyData((prev) => ({
      ...prev,
      exercises:
        outcome === 'deleted'
          ? prev.exercises.filter((e) => e.id !== id)
          : prev.exercises.map((e) => (e.id === id ? { ...e, archived: true } : e)),
    }));
    return outcome;
  }, [applyData]);

  /* --------------------------------------------------------------- workouts */

  const startWorkout = useCallback<AppStore['startWorkout']>(
    async (options = {}) => {
      const routine = options.routineId
        ? await repo.listRoutines().then((rs) => rs.find((r) => r.id === options.routineId))
        : undefined;

      // Pre-fill sets from the routine's targets so the user only confirms numbers.
      const entries: WorkoutExercise[] = (routine?.exercises ?? []).map((re) => ({
        id: newId('we-'),
        exerciseId: re.exerciseId,
        restSec: re.restSec,
        sets: Array.from({ length: Math.max(1, re.targetSets) }, () =>
          makeSet({ reps: re.targetReps, weightKg: re.targetWeightKg ?? 0 }),
        ),
      }));

      const workout: Workout = {
        id: newId('w-'),
        title: options.title ?? routine?.name ?? 'Workout',
        startedAt: Date.now(),
        routineId: routine?.id,
        entries,
      };

      await repo.saveWorkout(workout);
      applyData((prev) => ({ ...prev, workouts: [workout, ...prev.workouts] }));
      return workout;
    },
    [applyData],
  );

  const updateWorkout = useCallback<AppStore['updateWorkout']>(
    (workout) => persistWorkout(workout),
    [persistWorkout],
  );

  const finishWorkout = useCallback<AppStore['finishWorkout']>(
    (id) =>
      mutateWorkout(id, (workout) => ({
        ...workout,
        finishedAt: Date.now(),
        // Drop exercises that were added but never logged, so history stays clean.
        entries: workout.entries.filter((e) => e.sets.some((s) => s.completed)),
      })),
    [mutateWorkout],
  );

  const deleteWorkout = useCallback<AppStore['deleteWorkout']>(async (id) => {
    await repo.deleteWorkout(id);
    applyData((prev) => ({ ...prev, workouts: prev.workouts.filter((w) => w.id !== id) }));
  }, [applyData]);

  const addExerciseToWorkout = useCallback<AppStore['addExerciseToWorkout']>(
    (workoutId, exerciseId) =>
      mutateWorkout(workoutId, (workout) => ({
        ...workout,
        entries: [
          ...workout.entries,
          { id: newId('we-'), exerciseId, sets: [makeSet()] },
        ],
      })),
    [mutateWorkout],
  );

  const removeExerciseFromWorkout = useCallback<AppStore['removeExerciseFromWorkout']>(
    (workoutId, entryId) =>
      mutateWorkout(workoutId, (workout) => ({
        ...workout,
        entries: workout.entries.filter((e) => e.id !== entryId),
      })),
    [mutateWorkout],
  );

  const addSet = useCallback<AppStore['addSet']>(
    (workoutId, entryId, seed) =>
      mutateEntry(workoutId, entryId, (entry) => {
        // Default the new set to the previous one's numbers — the common case is
        // repeating weight and reps across a straight-set scheme.
        const last = entry.sets[entry.sets.length - 1];
        return {
          ...entry,
          sets: [
            ...entry.sets,
            makeSet({ weightKg: last?.weightKg ?? 0, reps: last?.reps ?? 0, ...seed }),
          ],
        };
      }),
    [mutateEntry],
  );

  const updateSet = useCallback<AppStore['updateSet']>(
    (workoutId, entryId, setId, patch) =>
      mutateEntry(workoutId, entryId, (entry) => ({
        ...entry,
        sets: entry.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
      })),
    [mutateEntry],
  );

  const removeSet = useCallback<AppStore['removeSet']>(
    (workoutId, entryId, setId) =>
      mutateEntry(workoutId, entryId, (entry) => ({
        ...entry,
        sets: entry.sets.filter((s) => s.id !== setId),
      })),
    [mutateEntry],
  );

  const reorderWorkoutEntry = useCallback<AppStore['reorderWorkoutEntry']>(
    (workoutId, entryId, direction) =>
      mutateWorkout(workoutId, (workout) => {
        const index = workout.entries.findIndex((e) => e.id === entryId);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= workout.entries.length) return workout;
        const entries = [...workout.entries];
        const [moved] = entries.splice(index, 1);
        entries.splice(target, 0, moved!);
        return { ...workout, entries };
      }),
    [mutateWorkout],
  );

  /* --------------------------------------------------------------- routines */

  const saveRoutine = useCallback<AppStore['saveRoutine']>(async (routine) => {
    await repo.saveRoutine(routine);
    applyData((prev) => {
      const exists = prev.routines.some((r) => r.id === routine.id);
      const routines = exists
        ? prev.routines.map((r) => (r.id === routine.id ? routine : r))
        : [...prev.routines, routine];
      return { ...prev, routines: routines.sort((a, b) => a.name.localeCompare(b.name)) };
    });
  }, [applyData]);

  const createRoutine = useCallback<AppStore['createRoutine']>(
    async (name, exercises = []) => {
      const routine: Routine = {
        id: newId('r-'),
        name: name.trim() || 'New routine',
        exercises,
        createdAt: Date.now(),
      };
      await saveRoutine(routine);
      return routine;
    },
    [saveRoutine],
  );

  const deleteRoutine = useCallback<AppStore['deleteRoutine']>(async (id) => {
    await repo.deleteRoutine(id);
    applyData((prev) => ({ ...prev, routines: prev.routines.filter((r) => r.id !== id) }));
  }, [applyData]);

  /* ---------------------------------------------------------------- metrics */

  const upsertMetric = useCallback<AppStore['upsertMetric']>(
    async (input) => {
      await repo.upsertMetric(input);
      // Re-read rather than patch: an upsert may have merged into an existing day.
      const metrics = await repo.listMetrics();
      applyData((prev) => ({ ...prev, metrics }));
    },
    [applyData],
  );

  const deleteMetric = useCallback<AppStore['deleteMetric']>(
    async (id) => {
      await repo.deleteMetric(id);
      applyData((prev) => ({ ...prev, metrics: prev.metrics.filter((m) => m.id !== id) }));
    },
    [applyData],
  );

  /* --------------------------------------------------------------- settings */

  const updateSettings = useCallback<AppStore['updateSettings']>(async (patch) => {
    let next: Settings = DEFAULT_SETTINGS;
    applyData((prev) => {
      next = { ...prev.settings, ...patch };
      return { ...prev, settings: next };
    });
    await repo.saveSettings(next);
  }, [applyData]);

  /* ---------------------------------------------------------------- data ops */

  const importData = useCallback<AppStore['importData']>(
    async (payload, mode) => {
      const summary = await repo.importAll(payload, mode);
      await load();
      return summary;
    },
    [load],
  );

  const clearAllData = useCallback<AppStore['clearAllData']>(async () => {
    await repo.clearAllData();
    await load();
  }, [load]);

  /* ----------------------------------------------------------------- lookup */

  const exerciseIndex = useMemo(
    () => new Map(data.exercises.map((e) => [e.id, e])),
    [data.exercises],
  );

  const exerciseById = useCallback((id: ID) => exerciseIndex.get(id), [exerciseIndex]);
  const exerciseName = useCallback(
    (id: ID) => exerciseIndex.get(id)?.name ?? 'Removed exercise',
    [exerciseIndex],
  );

  const activeWorkout = useMemo(() => findActiveWorkout(data.workouts), [data.workouts]);

  const value = useMemo<AppStore>(
    () => ({
      ...data,
      ready,
      error,
      activeWorkout,
      exerciseById,
      exerciseName,
      reload: load,
      createExercise,
      updateExercise,
      deleteExercise,
      startWorkout,
      updateWorkout,
      finishWorkout,
      discardWorkout: deleteWorkout,
      deleteWorkout,
      addExerciseToWorkout,
      removeExerciseFromWorkout,
      addSet,
      updateSet,
      removeSet,
      reorderWorkoutEntry,
      saveRoutine,
      createRoutine,
      deleteRoutine,
      upsertMetric,
      deleteMetric,
      updateSettings,
      importData,
      clearAllData,
    }),
    [
      data,
      ready,
      error,
      activeWorkout,
      exerciseById,
      exerciseName,
      load,
      createExercise,
      updateExercise,
      deleteExercise,
      startWorkout,
      updateWorkout,
      finishWorkout,
      deleteWorkout,
      addExerciseToWorkout,
      removeExerciseFromWorkout,
      addSet,
      updateSet,
      removeSet,
      reorderWorkoutEntry,
      saveRoutine,
      createRoutine,
      deleteRoutine,
      upsertMetric,
      deleteMetric,
      updateSettings,
      importData,
      clearAllData,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
