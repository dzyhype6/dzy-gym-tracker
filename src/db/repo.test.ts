import { beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import * as repo from './repo.ts';
import { resetDbConnection } from './idb.ts';
import { SEED_EXERCISE_COUNT } from './seed.ts';
import { startOfDay } from '../lib/date.ts';
import type { Workout } from './schema.ts';

beforeEach(() => {
  // Each test gets a pristine database.
  globalThis.indexedDB = new IDBFactory();
  resetDbConnection();
});

describe('ensureSeeded', () => {
  it('populates the exercise library on first run', async () => {
    await repo.ensureSeeded();
    expect(await repo.listExercises()).toHaveLength(SEED_EXERCISE_COUNT);
  });

  it('does not duplicate on a second run', async () => {
    await repo.ensureSeeded();
    await repo.ensureSeeded();
    expect(await repo.listExercises()).toHaveLength(SEED_EXERCISE_COUNT);
  });

  it('returns exercises sorted by name', async () => {
    await repo.ensureSeeded();
    const names = (await repo.listExercises()).map((e) => e.name);
    expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
  });
});

describe('exercises', () => {
  it('creates a custom exercise with a trimmed name', async () => {
    const exercise = await repo.createExercise({
      name: '  Zercher Squat  ',
      muscleGroup: 'legs',
      equipment: 'barbell',
    });
    expect(exercise.name).toBe('Zercher Squat');
    expect(exercise.isCustom).toBe(true);
  });

  it('hard-deletes an exercise no workout references', async () => {
    const exercise = await repo.createExercise({
      name: 'Temp',
      muscleGroup: 'core',
      equipment: 'other',
    });
    expect(await repo.deleteExercise(exercise.id)).toBe('deleted');
    expect(await repo.listExercises()).toHaveLength(0);
  });

  it('archives instead of deleting when history references it', async () => {
    const exercise = await repo.createExercise({
      name: 'Used',
      muscleGroup: 'chest',
      equipment: 'barbell',
    });
    const workout: Workout = {
      id: 'w1',
      title: 'W',
      startedAt: Date.now(),
      finishedAt: Date.now(),
      entries: [
        {
          id: 'e1',
          exerciseId: exercise.id,
          sets: [{ id: 's1', weightKg: 60, reps: 5, completed: true }],
        },
      ],
    };
    await repo.saveWorkout(workout);

    expect(await repo.deleteExercise(exercise.id)).toBe('archived');
    const stored = await repo.listExercises();
    expect(stored).toHaveLength(1);
    expect(stored[0]!.archived).toBe(true);
  });
});

describe('workouts', () => {
  it('lists newest first', async () => {
    const base = { title: 'W', entries: [] };
    await repo.saveWorkout({ id: 'a', startedAt: 1000, ...base });
    await repo.saveWorkout({ id: 'b', startedAt: 3000, ...base });
    await repo.saveWorkout({ id: 'c', startedAt: 2000, ...base });
    expect((await repo.listWorkouts()).map((w) => w.id)).toEqual(['b', 'c', 'a']);
  });

  it('deletes a workout', async () => {
    await repo.saveWorkout({ id: 'a', title: 'W', startedAt: 1, entries: [] });
    await repo.deleteWorkout('a');
    expect(await repo.listWorkouts()).toHaveLength(0);
  });
});

describe('metrics', () => {
  it('normalises the date to the start of day', async () => {
    const noon = new Date(2026, 0, 15, 12, 30).getTime();
    const metric = await repo.upsertMetric({ date: noon, weightKg: 80 });
    expect(metric.date).toBe(startOfDay(noon));
  });

  it('overwrites rather than duplicating an entry for the same day', async () => {
    const morning = new Date(2026, 0, 15, 8).getTime();
    const evening = new Date(2026, 0, 15, 20).getTime();
    await repo.upsertMetric({ date: morning, weightKg: 80 });
    await repo.upsertMetric({ date: evening, weightKg: 81 });

    const all = await repo.listMetrics();
    expect(all).toHaveLength(1);
    expect(all[0]!.weightKg).toBe(81);
  });

  it('keeps separate days apart and sorts ascending', async () => {
    await repo.upsertMetric({ date: new Date(2026, 0, 16).getTime(), weightKg: 81 });
    await repo.upsertMetric({ date: new Date(2026, 0, 15).getTime(), weightKg: 80 });
    expect((await repo.listMetrics()).map((m) => m.weightKg)).toEqual([80, 81]);
  });
});

describe('settings', () => {
  it('returns defaults before anything is saved', async () => {
    expect((await repo.getSettings()).units).toBe('kg');
  });

  it('round-trips a saved change', async () => {
    const settings = await repo.getSettings();
    await repo.saveSettings({ ...settings, units: 'lb', defaultRestSec: 120 });
    const stored = await repo.getSettings();
    expect(stored.units).toBe('lb');
    expect(stored.defaultRestSec).toBe(120);
  });

  it('fills in fields missing from an older stored record', async () => {
    // Simulates a settings object written by a previous app version.
    await repo.saveSettings({ units: 'lb' } as never);
    const stored = await repo.getSettings();
    expect(stored.units).toBe('lb');
    expect(stored.autoStartRestTimer).toBe(true);
  });
});

describe('export / import', () => {
  it('exports a backup that imports back cleanly', async () => {
    await repo.ensureSeeded();
    await repo.saveWorkout({ id: 'w1', title: 'W', startedAt: 1, finishedAt: 2, entries: [] });
    await repo.upsertMetric({ date: Date.now(), weightKg: 80 });

    const backup = await repo.exportAll();
    expect(backup.format).toBe('dzy-gym-tracker');

    await repo.clearAllData();
    const summary = await repo.importAll(backup, 'replace');

    expect(summary.workouts).toBe(1);
    expect(await repo.listWorkouts()).toHaveLength(1);
    expect(await repo.listMetrics()).toHaveLength(1);
  });

  it('replace mode discards existing local data', async () => {
    await repo.saveWorkout({ id: 'local', title: 'W', startedAt: 1, entries: [] });
    const backup = { ...(await repo.exportAll()), workouts: [] };
    await repo.saveWorkout({ id: 'local', title: 'W', startedAt: 1, entries: [] });

    await repo.importAll(backup, 'replace');
    expect(await repo.listWorkouts()).toHaveLength(0);
  });

  it('merge mode keeps existing local data', async () => {
    await repo.saveWorkout({ id: 'local', title: 'Local', startedAt: 1, entries: [] });
    const backup = await repo.exportAll();
    backup.workouts = [{ id: 'remote', title: 'Remote', startedAt: 2, entries: [] }];

    await repo.importAll(backup, 'merge');
    expect((await repo.listWorkouts()).map((w) => w.id).sort()).toEqual(['local', 'remote']);
  });

  it('rejects a file from another app', async () => {
    await expect(repo.importAll({ format: 'other', version: 1 }, 'merge')).rejects.toThrow(
      repo.ImportError,
    );
  });

  it('rejects a backup from a newer app version', async () => {
    await expect(
      repo.importAll({ format: 'dzy-gym-tracker', version: 99 }, 'merge'),
    ).rejects.toThrow(/newer than this app supports/);
  });

  it('rejects a structurally incomplete backup', async () => {
    await expect(
      repo.importAll({ format: 'dzy-gym-tracker', version: 1, exercises: [] }, 'merge'),
    ).rejects.toThrow(/workouts/);
  });

  it('rejects non-object input', async () => {
    await expect(repo.importAll(null, 'merge')).rejects.toThrow(repo.ImportError);
  });
});

describe('clearAllData', () => {
  it('wipes user data but restores the seed library', async () => {
    await repo.ensureSeeded();
    await repo.saveWorkout({ id: 'w1', title: 'W', startedAt: 1, entries: [] });

    await repo.clearAllData();

    expect(await repo.listWorkouts()).toHaveLength(0);
    expect(await repo.listExercises()).toHaveLength(SEED_EXERCISE_COUNT);
  });
});
