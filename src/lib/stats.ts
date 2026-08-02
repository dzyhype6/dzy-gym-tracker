import type { Exercise, ID, SetEntry, Workout, WorkoutExercise } from '../db/schema.ts';
import { startOfDay, startOfWeek, daysBetween } from './date.ts';

/** A set counts toward training stats only if it was completed and isn't a warm-up. */
export function isWorkingSet(set: SetEntry): boolean {
  return set.completed && !set.isWarmup;
}

export function setVolume(set: SetEntry): number {
  return set.weightKg * set.reps;
}

export function entryVolume(entry: WorkoutExercise): number {
  return entry.sets.filter(isWorkingSet).reduce((sum, s) => sum + setVolume(s), 0);
}

export function workoutVolume(workout: Workout): number {
  return workout.entries.reduce((sum, e) => sum + entryVolume(e), 0);
}

export function workoutSetCount(workout: Workout): number {
  return workout.entries.reduce((sum, e) => sum + e.sets.filter(isWorkingSet).length, 0);
}

export function workoutRepCount(workout: Workout): number {
  return workout.entries.reduce(
    (sum, e) => sum + e.sets.filter(isWorkingSet).reduce((n, s) => n + s.reps, 0),
    0,
  );
}

export function workoutDurationMs(workout: Workout): number {
  if (!workout.finishedAt) return 0;
  return Math.max(0, workout.finishedAt - workout.startedAt);
}

/**
 * Epley one-rep-max estimate. Accurate enough in the 1-12 rep range, which is
 * where nearly all logged sets live; above that it drifts optimistic, so callers
 * showing this to users should treat it as a trend line, not a true max.
 */
export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (reps <= 0 || weightKg <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

export function isFinished(workout: Workout): boolean {
  return workout.finishedAt !== undefined;
}

export function findActiveWorkout(workouts: Workout[]): Workout | undefined {
  return workouts.find((w) => !isFinished(w));
}

export function finishedWorkouts(workouts: Workout[]): Workout[] {
  return workouts.filter(isFinished);
}

/* --------------------------------------------------------------- per-exercise */

export interface ExercisePersonalRecords {
  exerciseId: ID;
  /** Heaviest completed working set. */
  maxWeightKg: number;
  /** Reps performed in that heaviest set, for context. */
  maxWeightReps: number;
  /** Best estimated 1RM across all working sets. */
  bestOneRepMax: number;
  /** Highest single-session volume for this exercise. */
  bestSessionVolume: number;
  /** Most reps in a single working set. */
  maxReps: number;
  totalSets: number;
  totalVolume: number;
  lastPerformedAt?: number;
}

export function personalRecordsFor(exerciseId: ID, workouts: Workout[]): ExercisePersonalRecords {
  const pr: ExercisePersonalRecords = {
    exerciseId,
    maxWeightKg: 0,
    maxWeightReps: 0,
    bestOneRepMax: 0,
    bestSessionVolume: 0,
    maxReps: 0,
    totalSets: 0,
    totalVolume: 0,
  };

  for (const workout of finishedWorkouts(workouts)) {
    let sessionVolume = 0;
    let performed = false;

    for (const entry of workout.entries) {
      if (entry.exerciseId !== exerciseId) continue;
      for (const set of entry.sets) {
        if (!isWorkingSet(set)) continue;
        performed = true;
        pr.totalSets += 1;
        pr.totalVolume += setVolume(set);
        sessionVolume += setVolume(set);
        if (set.weightKg > pr.maxWeightKg) {
          pr.maxWeightKg = set.weightKg;
          pr.maxWeightReps = set.reps;
        }
        pr.bestOneRepMax = Math.max(pr.bestOneRepMax, estimateOneRepMax(set.weightKg, set.reps));
        pr.maxReps = Math.max(pr.maxReps, set.reps);
      }
    }

    if (performed) {
      pr.bestSessionVolume = Math.max(pr.bestSessionVolume, sessionVolume);
      pr.lastPerformedAt = Math.max(pr.lastPerformedAt ?? 0, workout.startedAt);
    }
  }

  return pr;
}

export interface ExerciseSessionPoint {
  workoutId: ID;
  date: number;
  volume: number;
  topSetWeightKg: number;
  bestOneRepMax: number;
  totalReps: number;
  setCount: number;
}

/** Chronological per-session history for one exercise — the progress chart source. */
export function exerciseHistory(exerciseId: ID, workouts: Workout[]): ExerciseSessionPoint[] {
  const points: ExerciseSessionPoint[] = [];

  for (const workout of finishedWorkouts(workouts)) {
    let volume = 0;
    let topSetWeightKg = 0;
    let bestOneRepMax = 0;
    let totalReps = 0;
    let setCount = 0;

    for (const entry of workout.entries) {
      if (entry.exerciseId !== exerciseId) continue;
      for (const set of entry.sets) {
        if (!isWorkingSet(set)) continue;
        volume += setVolume(set);
        totalReps += set.reps;
        setCount += 1;
        topSetWeightKg = Math.max(topSetWeightKg, set.weightKg);
        bestOneRepMax = Math.max(bestOneRepMax, estimateOneRepMax(set.weightKg, set.reps));
      }
    }

    if (setCount > 0) {
      points.push({
        workoutId: workout.id,
        date: workout.startedAt,
        volume,
        topSetWeightKg,
        bestOneRepMax,
        totalReps,
        setCount,
      });
    }
  }

  return points.sort((a, b) => a.date - b.date);
}

/**
 * The most recent completed performance of an exercise, used to pre-fill the
 * next session's sets so the user doesn't retype the same numbers every week.
 */
export function lastPerformance(
  exerciseId: ID,
  workouts: Workout[],
  excludeWorkoutId?: ID,
): { workout: Workout; entry: WorkoutExercise } | undefined {
  const candidates = finishedWorkouts(workouts)
    .filter((w) => w.id !== excludeWorkoutId)
    .sort((a, b) => b.startedAt - a.startedAt);

  for (const workout of candidates) {
    const entry = workout.entries.find(
      (e) => e.exerciseId === exerciseId && e.sets.some(isWorkingSet),
    );
    if (entry) return { workout, entry };
  }
  return undefined;
}

/* ------------------------------------------------------------------ aggregate */

export interface VolumePoint {
  /** Start of the bucket (day or week). */
  date: number;
  volume: number;
  workouts: number;
  sets: number;
}

export function volumeByWeek(workouts: Workout[], weeks = 12, now = Date.now()): VolumePoint[] {
  const buckets = new Map<number, VolumePoint>();
  const firstWeek = startOfWeek(now) - (weeks - 1) * 7 * 86_400_000;

  // Pre-create every bucket so gaps render as zero instead of collapsing the axis.
  for (let i = 0; i < weeks; i++) {
    const date = firstWeek + i * 7 * 86_400_000;
    buckets.set(date, { date, volume: 0, workouts: 0, sets: 0 });
  }

  for (const workout of finishedWorkouts(workouts)) {
    const week = startOfWeek(workout.startedAt);
    const bucket = buckets.get(week);
    if (!bucket) continue;
    bucket.volume += workoutVolume(workout);
    bucket.workouts += 1;
    bucket.sets += workoutSetCount(workout);
  }

  return [...buckets.values()].sort((a, b) => a.date - b.date);
}

export function volumeByMuscleGroup(
  workouts: Workout[],
  exercises: Exercise[],
  sinceTs = 0,
): { muscleGroup: string; volume: number; sets: number }[] {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const totals = new Map<string, { volume: number; sets: number }>();

  for (const workout of finishedWorkouts(workouts)) {
    if (workout.startedAt < sinceTs) continue;
    for (const entry of workout.entries) {
      const group = byId.get(entry.exerciseId)?.muscleGroup ?? 'other';
      const current = totals.get(group) ?? { volume: 0, sets: 0 };
      current.volume += entryVolume(entry);
      current.sets += entry.sets.filter(isWorkingSet).length;
      totals.set(group, current);
    }
  }

  return [...totals.entries()]
    .map(([muscleGroup, v]) => ({ muscleGroup, ...v }))
    .filter((row) => row.sets > 0)
    .sort((a, b) => b.volume - a.volume);
}

/**
 * Consecutive-day training streak ending today or yesterday. Yesterday still
 * counts so the streak doesn't visibly break before you've trained today.
 */
export function currentStreak(workouts: Workout[], now = Date.now()): number {
  const days = new Set(finishedWorkouts(workouts).map((w) => startOfDay(w.startedAt)));
  if (days.size === 0) return 0;

  const today = startOfDay(now);
  let cursor = days.has(today) ? today : today - 86_400_000;
  if (!days.has(cursor)) return 0;

  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor -= 86_400_000;
  }
  return streak;
}

export function longestStreak(workouts: Workout[]): number {
  const days = [...new Set(finishedWorkouts(workouts).map((w) => startOfDay(w.startedAt)))].sort(
    (a, b) => a - b,
  );
  if (days.length === 0) return 0;

  let best = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    const gap = daysBetween(days[i - 1]!, days[i]!);
    run = gap === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

export interface OverallStats {
  totalWorkouts: number;
  totalVolume: number;
  totalSets: number;
  totalReps: number;
  totalDurationMs: number;
  workoutsThisWeek: number;
  volumeThisWeek: number;
  currentStreak: number;
  longestStreak: number;
  averageWorkoutsPerWeek: number;
}

export function overallStats(workouts: Workout[], now = Date.now()): OverallStats {
  const done = finishedWorkouts(workouts);
  const weekStart = startOfWeek(now);
  const thisWeek = done.filter((w) => w.startedAt >= weekStart);

  const firstAt = done.reduce((min, w) => Math.min(min, w.startedAt), Number.POSITIVE_INFINITY);
  const weeksTracked =
    done.length === 0 ? 0 : Math.max(1, Math.ceil((now - firstAt) / (7 * 86_400_000)));

  return {
    totalWorkouts: done.length,
    totalVolume: done.reduce((sum, w) => sum + workoutVolume(w), 0),
    totalSets: done.reduce((sum, w) => sum + workoutSetCount(w), 0),
    totalReps: done.reduce((sum, w) => sum + workoutRepCount(w), 0),
    totalDurationMs: done.reduce((sum, w) => sum + workoutDurationMs(w), 0),
    workoutsThisWeek: thisWeek.length,
    volumeThisWeek: thisWeek.reduce((sum, w) => sum + workoutVolume(w), 0),
    currentStreak: currentStreak(done, now),
    longestStreak: longestStreak(done),
    averageWorkoutsPerWeek: weeksTracked === 0 ? 0 : done.length / weeksTracked,
  };
}

/**
 * Records set during one specific workout — drives the "New PR" badges shown on
 * the session summary. A record counts only if it beats every *earlier* session.
 */
export interface AchievedRecord {
  exerciseId: ID;
  kind: 'weight' | 'oneRepMax' | 'volume';
  value: number;
  previous: number;
}

export function recordsSetIn(workout: Workout, allWorkouts: Workout[]): AchievedRecord[] {
  const earlier = finishedWorkouts(allWorkouts).filter(
    (w) => w.id !== workout.id && w.startedAt < workout.startedAt,
  );
  const records: AchievedRecord[] = [];

  for (const entry of workout.entries) {
    const working = entry.sets.filter(isWorkingSet);
    if (working.length === 0) continue;

    const prior = personalRecordsFor(entry.exerciseId, earlier);
    const maxWeight = Math.max(...working.map((s) => s.weightKg));
    const bestOrm = Math.max(...working.map((s) => estimateOneRepMax(s.weightKg, s.reps)));
    const volume = entryVolume(entry);

    if (maxWeight > prior.maxWeightKg) {
      records.push({
        exerciseId: entry.exerciseId,
        kind: 'weight',
        value: maxWeight,
        previous: prior.maxWeightKg,
      });
    }
    if (bestOrm > prior.bestOneRepMax) {
      records.push({
        exerciseId: entry.exerciseId,
        kind: 'oneRepMax',
        value: bestOrm,
        previous: prior.bestOneRepMax,
      });
    }
    if (volume > prior.bestSessionVolume) {
      records.push({
        exerciseId: entry.exerciseId,
        kind: 'volume',
        value: volume,
        previous: prior.bestSessionVolume,
      });
    }
  }

  return records;
}

/** Exercises ranked by how often they were trained — powers the Progress picker. */
export function mostTrainedExercises(
  workouts: Workout[],
  limit = 8,
): { exerciseId: ID; sessions: number }[] {
  const counts = new Map<ID, number>();
  for (const workout of finishedWorkouts(workouts)) {
    const seen = new Set<ID>();
    for (const entry of workout.entries) {
      if (seen.has(entry.exerciseId)) continue;
      if (!entry.sets.some(isWorkingSet)) continue;
      seen.add(entry.exerciseId);
      counts.set(entry.exerciseId, (counts.get(entry.exerciseId) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([exerciseId, sessions]) => ({ exerciseId, sessions }))
    .sort((a, b) => b.sessions - a.sessions)
    .slice(0, limit);
}
