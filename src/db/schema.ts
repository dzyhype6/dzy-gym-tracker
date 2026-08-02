/**
 * Core domain model.
 *
 * Weight is stored in kilograms everywhere in the data layer. Conversion to the
 * user's preferred unit happens at the UI boundary only (see lib/units.ts), so
 * historical records stay comparable if the unit preference changes.
 */

export type ID = string;

export const MUSCLE_GROUPS = [
  'chest',
  'back',
  'shoulders',
  'arms',
  'legs',
  'core',
  'fullBody',
  'cardio',
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const EQUIPMENT = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'kettlebell',
  'band',
  'other',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export interface Exercise {
  id: ID;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: Equipment;
  /** Seeded exercises are false; user-created are true. */
  isCustom: boolean;
  notes?: string;
  /** Hidden from pickers but kept so historical workouts still resolve. */
  archived?: boolean;
  createdAt: number;
}

export interface SetEntry {
  id: ID;
  weightKg: number;
  reps: number;
  /** Rate of perceived exertion, 1-10. Optional. */
  rpe?: number;
  completed: boolean;
  /** Warm-up sets are excluded from volume and PR calculations. */
  isWarmup?: boolean;
}

export interface WorkoutExercise {
  id: ID;
  exerciseId: ID;
  sets: SetEntry[];
  notes?: string;
  restSec?: number;
}

export interface Workout {
  id: ID;
  title: string;
  startedAt: number;
  /** Undefined while the workout is in progress. At most one such workout exists. */
  finishedAt?: number;
  routineId?: ID;
  entries: WorkoutExercise[];
  notes?: string;
}

export interface RoutineExercise {
  id: ID;
  exerciseId: ID;
  targetSets: number;
  targetReps: number;
  targetWeightKg?: number;
  restSec?: number;
}

export interface Routine {
  id: ID;
  name: string;
  description?: string;
  exercises: RoutineExercise[];
  createdAt: number;
}

export interface BodyMetric {
  id: ID;
  /** Start-of-day timestamp; one entry per day is enforced by the repository. */
  date: number;
  weightKg?: number;
  bodyFatPct?: number;
  notes?: string;
}

export type Unit = 'kg' | 'lb';
export type ThemePreference = 'system' | 'light' | 'dark';

export interface Settings {
  units: Unit;
  defaultRestSec: number;
  theme: ThemePreference;
  /** Show a rest timer automatically after completing a set. */
  autoStartRestTimer: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  units: 'kg',
  defaultRestSec: 90,
  theme: 'system',
  autoStartRestTimer: true,
};

/** Shape of the export/import file. */
export interface BackupFile {
  format: 'dzy-gym-tracker';
  version: number;
  exportedAt: number;
  exercises: Exercise[];
  workouts: Workout[];
  routines: Routine[];
  metrics: BodyMetric[];
  settings: Settings;
}

export const BACKUP_VERSION = 1;
