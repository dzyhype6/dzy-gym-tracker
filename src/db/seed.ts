import type { Equipment, Exercise, MuscleGroup } from './schema.ts';

type SeedRow = [name: string, muscleGroup: MuscleGroup, equipment: Equipment];

/**
 * A starter library so a new user can log a workout immediately instead of
 * typing in every movement first. Ids are stable slugs so re-seeding is
 * idempotent and imports from another device line up.
 */
const SEED_ROWS: SeedRow[] = [
  // Chest
  ['Bench Press', 'chest', 'barbell'],
  ['Incline Bench Press', 'chest', 'barbell'],
  ['Dumbbell Bench Press', 'chest', 'dumbbell'],
  ['Incline Dumbbell Press', 'chest', 'dumbbell'],
  ['Chest Fly', 'chest', 'cable'],
  ['Push-Up', 'chest', 'bodyweight'],
  ['Chest Press Machine', 'chest', 'machine'],
  ['Dip', 'chest', 'bodyweight'],

  // Back
  ['Deadlift', 'back', 'barbell'],
  ['Barbell Row', 'back', 'barbell'],
  ['Pull-Up', 'back', 'bodyweight'],
  ['Chin-Up', 'back', 'bodyweight'],
  ['Lat Pulldown', 'back', 'cable'],
  ['Seated Cable Row', 'back', 'cable'],
  ['Dumbbell Row', 'back', 'dumbbell'],
  ['T-Bar Row', 'back', 'machine'],
  ['Face Pull', 'back', 'cable'],
  ['Rack Pull', 'back', 'barbell'],

  // Shoulders
  ['Overhead Press', 'shoulders', 'barbell'],
  ['Seated Dumbbell Press', 'shoulders', 'dumbbell'],
  ['Lateral Raise', 'shoulders', 'dumbbell'],
  ['Rear Delt Fly', 'shoulders', 'dumbbell'],
  ['Front Raise', 'shoulders', 'dumbbell'],
  ['Arnold Press', 'shoulders', 'dumbbell'],
  ['Upright Row', 'shoulders', 'cable'],

  // Arms
  ['Barbell Curl', 'arms', 'barbell'],
  ['Dumbbell Curl', 'arms', 'dumbbell'],
  ['Hammer Curl', 'arms', 'dumbbell'],
  ['Preacher Curl', 'arms', 'machine'],
  ['Cable Curl', 'arms', 'cable'],
  ['Triceps Pushdown', 'arms', 'cable'],
  ['Skull Crusher', 'arms', 'barbell'],
  ['Overhead Triceps Extension', 'arms', 'dumbbell'],
  ['Close-Grip Bench Press', 'arms', 'barbell'],

  // Legs
  ['Back Squat', 'legs', 'barbell'],
  ['Front Squat', 'legs', 'barbell'],
  ['Romanian Deadlift', 'legs', 'barbell'],
  ['Leg Press', 'legs', 'machine'],
  ['Bulgarian Split Squat', 'legs', 'dumbbell'],
  ['Walking Lunge', 'legs', 'dumbbell'],
  ['Leg Extension', 'legs', 'machine'],
  ['Leg Curl', 'legs', 'machine'],
  ['Hip Thrust', 'legs', 'barbell'],
  ['Calf Raise', 'legs', 'machine'],
  ['Goblet Squat', 'legs', 'kettlebell'],

  // Core
  ['Plank', 'core', 'bodyweight'],
  ['Hanging Leg Raise', 'core', 'bodyweight'],
  ['Cable Crunch', 'core', 'cable'],
  ['Russian Twist', 'core', 'other'],
  ['Ab Wheel Rollout', 'core', 'other'],

  // Full body / conditioning
  ['Clean and Press', 'fullBody', 'barbell'],
  ['Kettlebell Swing', 'fullBody', 'kettlebell'],
  ['Burpee', 'fullBody', 'bodyweight'],
  ['Farmer Carry', 'fullBody', 'dumbbell'],

  // Cardio
  ['Treadmill Run', 'cardio', 'machine'],
  ['Stationary Bike', 'cardio', 'machine'],
  ['Rowing Machine', 'cardio', 'machine'],
  ['Stair Climber', 'cardio', 'machine'],
  ['Jump Rope', 'cardio', 'other'],
];

export function slugifyExerciseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function buildSeedExercises(now = Date.now()): Exercise[] {
  return SEED_ROWS.map(([name, muscleGroup, equipment], i) => ({
    id: `seed-${slugifyExerciseName(name)}`,
    name,
    muscleGroup,
    equipment,
    isCustom: false,
    // Keep the seeded order stable rather than all sharing one timestamp.
    createdAt: now + i,
  }));
}

export const SEED_EXERCISE_COUNT = SEED_ROWS.length;
