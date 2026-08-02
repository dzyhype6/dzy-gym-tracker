import * as idb from './idb.ts';
import { STORES } from './idb.ts';
import { buildSeedExercises } from './seed.ts';
import { newId } from '../lib/id.ts';
import { startOfDay } from '../lib/date.ts';
import {
  BACKUP_VERSION,
  DEFAULT_SETTINGS,
  type BackupFile,
  type BodyMetric,
  type Exercise,
  type ID,
  type Routine,
  type Settings,
  type Workout,
} from './schema.ts';

const SETTINGS_KEY = 'singleton';

/* ------------------------------------------------------------------ exercises */

export async function listExercises(): Promise<Exercise[]> {
  const rows = await idb.getAll<Exercise>(STORES.exercises);
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveExercise(exercise: Exercise): Promise<Exercise> {
  await idb.put(STORES.exercises, exercise);
  return exercise;
}

export async function createExercise(
  input: Pick<Exercise, 'name' | 'muscleGroup' | 'equipment'> & { notes?: string },
): Promise<Exercise> {
  const exercise: Exercise = {
    id: newId('ex-'),
    name: input.name.trim(),
    muscleGroup: input.muscleGroup,
    equipment: input.equipment,
    notes: input.notes,
    isCustom: true,
    createdAt: Date.now(),
  };
  return saveExercise(exercise);
}

/**
 * Exercises referenced by a workout are archived rather than deleted, so past
 * sessions keep rendering a real name instead of "Unknown exercise".
 */
export async function deleteExercise(id: ID): Promise<'deleted' | 'archived'> {
  const workouts = await idb.getAll<Workout>(STORES.workouts);
  const referenced = workouts.some((w) => w.entries.some((e) => e.exerciseId === id));
  if (referenced) {
    const existing = await idb.get<Exercise>(STORES.exercises, id);
    if (existing) await idb.put(STORES.exercises, { ...existing, archived: true });
    return 'archived';
  }
  await idb.remove(STORES.exercises, id);
  return 'deleted';
}

/* ------------------------------------------------------------------- workouts */

export async function listWorkouts(): Promise<Workout[]> {
  const rows = await idb.getAll<Workout>(STORES.workouts);
  return rows.sort((a, b) => b.startedAt - a.startedAt);
}

export function saveWorkout(workout: Workout): Promise<void> {
  return idb.put(STORES.workouts, workout);
}

export function deleteWorkout(id: ID): Promise<void> {
  return idb.remove(STORES.workouts, id);
}

/* ------------------------------------------------------------------- routines */

export async function listRoutines(): Promise<Routine[]> {
  const rows = await idb.getAll<Routine>(STORES.routines);
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export function saveRoutine(routine: Routine): Promise<void> {
  return idb.put(STORES.routines, routine);
}

export function deleteRoutine(id: ID): Promise<void> {
  return idb.remove(STORES.routines, id);
}

/* -------------------------------------------------------------------- metrics */

export async function listMetrics(): Promise<BodyMetric[]> {
  const rows = await idb.getAll<BodyMetric>(STORES.metrics);
  return rows.sort((a, b) => a.date - b.date);
}

/**
 * One entry per calendar day: logging again for a day you already recorded
 * updates that entry instead of creating a duplicate point on the chart.
 */
export async function upsertMetric(input: Omit<BodyMetric, 'id'> & { id?: ID }): Promise<BodyMetric> {
  const date = startOfDay(input.date);
  const existing = (await idb.getAll<BodyMetric>(STORES.metrics)).find(
    (m) => startOfDay(m.date) === date && m.id !== input.id,
  );
  const metric: BodyMetric = {
    ...input,
    id: input.id ?? existing?.id ?? newId('bm-'),
    date,
  };
  await idb.put(STORES.metrics, metric);
  return metric;
}

export function deleteMetric(id: ID): Promise<void> {
  return idb.remove(STORES.metrics, id);
}

/* ------------------------------------------------------------------- settings */

export async function getSettings(): Promise<Settings> {
  const stored = await idb.get<Partial<Settings>>(STORES.settings, SETTINGS_KEY);
  // Spread over defaults so a settings field added in a later release is populated.
  return { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
}

export function saveSettings(settings: Settings): Promise<void> {
  return idb.put(STORES.settings, settings, SETTINGS_KEY);
}

/* ---------------------------------------------------------------- bootstrap */

/** Seeds the exercise library on first run. Safe to call on every start-up. */
export async function ensureSeeded(): Promise<void> {
  const existing = await idb.count(STORES.exercises);
  if (existing > 0) return;
  await idb.putMany(STORES.exercises, buildSeedExercises());
}

/* ------------------------------------------------------------ export / import */

export async function exportAll(): Promise<BackupFile> {
  const [exercises, workouts, routines, metrics, settings] = await Promise.all([
    listExercises(),
    listWorkouts(),
    listRoutines(),
    listMetrics(),
    getSettings(),
  ]);
  return {
    format: 'dzy-gym-tracker',
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    exercises,
    workouts,
    routines,
    metrics,
    settings,
  };
}

export class ImportError extends Error {}

function assertBackup(data: unknown): asserts data is BackupFile {
  if (typeof data !== 'object' || data === null) {
    throw new ImportError('That file is not valid JSON object data.');
  }
  const file = data as Partial<BackupFile>;
  if (file.format !== 'dzy-gym-tracker') {
    throw new ImportError('That file was not exported from dzy-gym-tracker.');
  }
  if (typeof file.version !== 'number' || file.version > BACKUP_VERSION) {
    throw new ImportError(
      `Backup version ${String(file.version)} is newer than this app supports. Update the app and try again.`,
    );
  }
  for (const key of ['exercises', 'workouts', 'routines', 'metrics'] as const) {
    if (!Array.isArray(file[key])) throw new ImportError(`Backup is missing its "${key}" list.`);
  }
}

export type ImportMode = 'replace' | 'merge';

export interface ImportSummary {
  exercises: number;
  workouts: number;
  routines: number;
  metrics: number;
}

/**
 * 'replace' wipes local data first; 'merge' keeps it and lets the imported rows
 * win on id collisions.
 */
export async function importAll(data: unknown, mode: ImportMode): Promise<ImportSummary> {
  assertBackup(data);

  if (mode === 'replace') {
    await Promise.all([
      idb.clear(STORES.exercises),
      idb.clear(STORES.workouts),
      idb.clear(STORES.routines),
      idb.clear(STORES.metrics),
    ]);
  }

  await idb.putMany(STORES.exercises, data.exercises);
  await idb.putMany(STORES.workouts, data.workouts);
  await idb.putMany(STORES.routines, data.routines);
  await idb.putMany(STORES.metrics, data.metrics);
  if (data.settings) await saveSettings({ ...DEFAULT_SETTINGS, ...data.settings });

  // A backup with an empty exercise list would otherwise leave the user with no
  // library at all, and its workouts pointing at names that no longer resolve.
  await ensureSeeded();

  return {
    exercises: data.exercises.length,
    workouts: data.workouts.length,
    routines: data.routines.length,
    metrics: data.metrics.length,
  };
}

export async function clearAllData(): Promise<void> {
  await Promise.all([
    idb.clear(STORES.exercises),
    idb.clear(STORES.workouts),
    idb.clear(STORES.routines),
    idb.clear(STORES.metrics),
    idb.clear(STORES.settings),
  ]);
  await ensureSeeded();
}
