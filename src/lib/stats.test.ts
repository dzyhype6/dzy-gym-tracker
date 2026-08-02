import { describe, expect, it } from 'vitest';
import {
  currentStreak,
  estimateOneRepMax,
  exerciseHistory,
  findActiveWorkout,
  lastPerformance,
  longestStreak,
  mostTrainedExercises,
  overallStats,
  personalRecordsFor,
  recordsSetIn,
  volumeByMuscleGroup,
  volumeByWeek,
  workoutRepCount,
  workoutSetCount,
  workoutVolume,
} from './stats.ts';
import type { Exercise, SetEntry, Workout } from '../db/schema.ts';

const DAY = 86_400_000;

let seq = 0;
function set(weightKg: number, reps: number, over: Partial<SetEntry> = {}): SetEntry {
  return { id: `s${seq++}`, weightKg, reps, completed: true, ...over };
}

function workout(
  id: string,
  startedAt: number,
  entries: { exerciseId: string; sets: SetEntry[] }[],
  finished = true,
): Workout {
  return {
    id,
    title: 'W',
    startedAt,
    finishedAt: finished ? startedAt + 3_600_000 : undefined,
    entries: entries.map((e, i) => ({ id: `${id}-e${i}`, ...e })),
  };
}

describe('volume', () => {
  it('sums weight x reps over completed working sets', () => {
    const w = workout('w1', 0, [{ exerciseId: 'bench', sets: [set(100, 5), set(100, 5)] }]);
    expect(workoutVolume(w)).toBe(1000);
    expect(workoutSetCount(w)).toBe(2);
    expect(workoutRepCount(w)).toBe(10);
  });

  it('excludes warm-up and uncompleted sets', () => {
    const w = workout('w1', 0, [
      {
        exerciseId: 'bench',
        sets: [
          set(40, 10, { isWarmup: true }),
          set(100, 5),
          set(100, 5, { completed: false }),
        ],
      },
    ]);
    expect(workoutVolume(w)).toBe(500);
    expect(workoutSetCount(w)).toBe(1);
  });

  it('ignores workouts that are still in progress', () => {
    const active = workout('w1', 0, [{ exerciseId: 'bench', sets: [set(100, 5)] }], false);
    expect(overallStats([active], 0).totalVolume).toBe(0);
    expect(findActiveWorkout([active])?.id).toBe('w1');
  });
});

describe('estimateOneRepMax', () => {
  it('returns the weight itself for a single', () => {
    expect(estimateOneRepMax(140, 1)).toBe(140);
  });

  it('applies the Epley formula above one rep', () => {
    expect(estimateOneRepMax(100, 5)).toBeCloseTo(116.667, 3);
  });

  it('is zero for degenerate input', () => {
    expect(estimateOneRepMax(0, 5)).toBe(0);
    expect(estimateOneRepMax(100, 0)).toBe(0);
  });
});

describe('personalRecordsFor', () => {
  const workouts = [
    workout('w1', 0, [{ exerciseId: 'bench', sets: [set(80, 8), set(90, 5)] }]),
    workout('w2', DAY, [{ exerciseId: 'bench', sets: [set(100, 3), set(60, 15)] }]),
    workout('w3', 2 * DAY, [{ exerciseId: 'squat', sets: [set(140, 5)] }]),
  ];

  it('tracks the heaviest set with its rep count', () => {
    const pr = personalRecordsFor('bench', workouts);
    expect(pr.maxWeightKg).toBe(100);
    expect(pr.maxWeightReps).toBe(3);
  });

  it('tracks best estimated 1RM across sessions', () => {
    const pr = personalRecordsFor('bench', workouts);
    // 100kg x 3 -> 110; 90x5 -> 105; 60x15 -> 90
    expect(pr.bestOneRepMax).toBeCloseTo(110, 5);
  });

  it('tracks best single-session volume, not lifetime volume', () => {
    const pr = personalRecordsFor('bench', workouts);
    // w1 = 640 + 450 = 1090; w2 = 300 + 900 = 1200
    expect(pr.bestSessionVolume).toBe(1200);
    expect(pr.totalVolume).toBe(2290);
  });

  it('records the most recent date the exercise was performed', () => {
    expect(personalRecordsFor('bench', workouts).lastPerformedAt).toBe(DAY);
    expect(personalRecordsFor('squat', workouts).lastPerformedAt).toBe(2 * DAY);
  });

  it('returns zeroed records for an untrained exercise', () => {
    const pr = personalRecordsFor('deadlift', workouts);
    expect(pr.maxWeightKg).toBe(0);
    expect(pr.totalSets).toBe(0);
    expect(pr.lastPerformedAt).toBeUndefined();
  });
});

describe('exerciseHistory', () => {
  it('produces one chronological point per session containing the exercise', () => {
    const workouts = [
      workout('w2', DAY, [{ exerciseId: 'bench', sets: [set(100, 3)] }]),
      workout('w1', 0, [{ exerciseId: 'bench', sets: [set(80, 8)] }]),
      workout('w3', 2 * DAY, [{ exerciseId: 'squat', sets: [set(140, 5)] }]),
    ];
    const history = exerciseHistory('bench', workouts);
    expect(history.map((p) => p.workoutId)).toEqual(['w1', 'w2']);
    expect(history[0]!.volume).toBe(640);
    expect(history[1]!.topSetWeightKg).toBe(100);
  });

  it('skips sessions where every set was a warm-up', () => {
    const workouts = [
      workout('w1', 0, [{ exerciseId: 'bench', sets: [set(40, 10, { isWarmup: true })] }]),
    ];
    expect(exerciseHistory('bench', workouts)).toHaveLength(0);
  });
});

describe('lastPerformance', () => {
  const workouts = [
    workout('w1', 0, [{ exerciseId: 'bench', sets: [set(80, 8)] }]),
    workout('w2', DAY, [{ exerciseId: 'bench', sets: [set(100, 3)] }]),
  ];

  it('returns the most recent finished session for the exercise', () => {
    expect(lastPerformance('bench', workouts)?.workout.id).toBe('w2');
  });

  it('can exclude the session currently being edited', () => {
    expect(lastPerformance('bench', workouts, 'w2')?.workout.id).toBe('w1');
  });

  it('returns undefined when never performed', () => {
    expect(lastPerformance('squat', workouts)).toBeUndefined();
  });
});

describe('streaks', () => {
  const now = new Date(2026, 0, 15, 12).getTime();
  const day = (offset: number) => new Date(2026, 0, 15 + offset, 9).getTime();

  it('counts consecutive days ending today', () => {
    const workouts = [
      workout('a', day(0), [{ exerciseId: 'x', sets: [set(50, 5)] }]),
      workout('b', day(-1), [{ exerciseId: 'x', sets: [set(50, 5)] }]),
      workout('c', day(-2), [{ exerciseId: 'x', sets: [set(50, 5)] }]),
    ];
    expect(currentStreak(workouts, now)).toBe(3);
  });

  it('still counts a streak that ends yesterday', () => {
    const workouts = [
      workout('b', day(-1), [{ exerciseId: 'x', sets: [set(50, 5)] }]),
      workout('c', day(-2), [{ exerciseId: 'x', sets: [set(50, 5)] }]),
    ];
    expect(currentStreak(workouts, now)).toBe(2);
  });

  it('is zero once two days are missed', () => {
    const workouts = [workout('c', day(-2), [{ exerciseId: 'x', sets: [set(50, 5)] }])];
    expect(currentStreak(workouts, now)).toBe(0);
  });

  it('counts two workouts on one day as a single streak day', () => {
    const workouts = [
      workout('a', new Date(2026, 0, 15, 8).getTime(), [{ exerciseId: 'x', sets: [set(50, 5)] }]),
      workout('b', new Date(2026, 0, 15, 18).getTime(), [{ exerciseId: 'x', sets: [set(50, 5)] }]),
    ];
    expect(currentStreak(workouts, now)).toBe(1);
  });

  it('finds the longest historical run', () => {
    const workouts = [-10, -9, -8, -5, -1, 0].map((o) =>
      workout(`w${o}`, day(o), [{ exerciseId: 'x', sets: [set(50, 5)] }]),
    );
    expect(longestStreak(workouts)).toBe(3);
  });

  it('handles an empty log', () => {
    expect(currentStreak([], now)).toBe(0);
    expect(longestStreak([])).toBe(0);
  });
});

describe('volumeByWeek', () => {
  it('emits a bucket per week including empty ones', () => {
    const now = new Date(2026, 0, 15).getTime();
    const points = volumeByWeek([], 4, now);
    expect(points).toHaveLength(4);
    expect(points.every((p) => p.volume === 0)).toBe(true);
    expect(points[0]!.date).toBeLessThan(points[3]!.date);
  });

  it('assigns a workout to its Monday-based week', () => {
    const now = new Date(2026, 0, 15).getTime();
    const w = workout('w', new Date(2026, 0, 14).getTime(), [
      { exerciseId: 'bench', sets: [set(100, 5)] },
    ]);
    const points = volumeByWeek([w], 4, now);
    expect(points[3]!.volume).toBe(500);
    expect(points[3]!.workouts).toBe(1);
  });
});

describe('volumeByMuscleGroup', () => {
  const exercises = [
    { id: 'bench', muscleGroup: 'chest' },
    { id: 'squat', muscleGroup: 'legs' },
  ] as Exercise[];

  it('groups volume by the exercise muscle group, descending', () => {
    const workouts = [
      workout('w1', 0, [
        { exerciseId: 'bench', sets: [set(100, 5)] },
        { exerciseId: 'squat', sets: [set(140, 5)] },
      ]),
    ];
    const rows = volumeByMuscleGroup(workouts, exercises);
    expect(rows.map((r) => r.muscleGroup)).toEqual(['legs', 'chest']);
    expect(rows[0]!.volume).toBe(700);
  });

  it('honours the since cutoff', () => {
    const workouts = [
      workout('old', 0, [{ exerciseId: 'bench', sets: [set(100, 5)] }]),
      workout('new', 10 * DAY, [{ exerciseId: 'squat', sets: [set(140, 5)] }]),
    ];
    const rows = volumeByMuscleGroup(workouts, exercises, 5 * DAY);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.muscleGroup).toBe('legs');
  });
});

describe('recordsSetIn', () => {
  it('reports records that beat every earlier session', () => {
    const earlier = workout('w1', 0, [{ exerciseId: 'bench', sets: [set(80, 5)] }]);
    const latest = workout('w2', DAY, [{ exerciseId: 'bench', sets: [set(100, 5)] }]);
    const records = recordsSetIn(latest, [earlier, latest]);
    expect(records.map((r) => r.kind).sort()).toEqual(['oneRepMax', 'volume', 'weight']);
    expect(records.find((r) => r.kind === 'weight')?.previous).toBe(80);
  });

  it('reports nothing when the session was lighter than before', () => {
    const earlier = workout('w1', 0, [{ exerciseId: 'bench', sets: [set(100, 5), set(100, 5)] }]);
    const latest = workout('w2', DAY, [{ exerciseId: 'bench', sets: [set(80, 5)] }]);
    expect(recordsSetIn(latest, [earlier, latest])).toHaveLength(0);
  });

  it('treats a first-ever session as a record', () => {
    const first = workout('w1', 0, [{ exerciseId: 'bench', sets: [set(60, 5)] }]);
    expect(recordsSetIn(first, [first]).length).toBeGreaterThan(0);
  });
});

describe('overallStats', () => {
  it('aggregates totals and this-week figures', () => {
    const now = new Date(2026, 0, 15, 12).getTime();
    const thisWeek = new Date(2026, 0, 13, 9).getTime();
    const lastWeek = new Date(2026, 0, 5, 9).getTime();
    const workouts = [
      workout('a', thisWeek, [{ exerciseId: 'x', sets: [set(100, 5)] }]),
      workout('b', lastWeek, [{ exerciseId: 'x', sets: [set(50, 5)] }]),
    ];
    const stats = overallStats(workouts, now);
    expect(stats.totalWorkouts).toBe(2);
    expect(stats.totalVolume).toBe(750);
    expect(stats.workoutsThisWeek).toBe(1);
    expect(stats.volumeThisWeek).toBe(500);
  });

  it('returns zeroes for an empty log without dividing by zero', () => {
    const stats = overallStats([], Date.now());
    expect(stats.totalWorkouts).toBe(0);
    expect(stats.averageWorkoutsPerWeek).toBe(0);
  });
});

describe('mostTrainedExercises', () => {
  it('ranks by number of distinct sessions', () => {
    const workouts = [
      workout('w1', 0, [
        { exerciseId: 'bench', sets: [set(100, 5)] },
        { exerciseId: 'bench', sets: [set(100, 5)] },
      ]),
      workout('w2', DAY, [
        { exerciseId: 'bench', sets: [set(100, 5)] },
        { exerciseId: 'squat', sets: [set(140, 5)] },
      ]),
    ];
    const ranked = mostTrainedExercises(workouts);
    expect(ranked[0]).toEqual({ exerciseId: 'bench', sessions: 2 });
    expect(ranked[1]).toEqual({ exerciseId: 'squat', sessions: 1 });
  });
});
