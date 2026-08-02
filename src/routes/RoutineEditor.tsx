import { useState } from 'react';
import { useStore } from '../store/AppStore.tsx';
import { navigate, useGoBack } from '../router.tsx';
import { useToast } from '../components/Toast.tsx';
import { ConfirmDialog } from '../components/Modal.tsx';
import { ExercisePicker } from '../components/ExercisePicker.tsx';
import { EmptyState, Field, PageHeader } from '../components/common.tsx';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
} from '../components/Icons.tsx';
import { newId } from '../lib/id.ts';
import { formatNumber, fromKg, toKg } from '../lib/units.ts';
import type { RoutineExercise } from '../db/schema.ts';

export function RoutineEditorPage({ routineId }: { routineId: string }) {
  const { routines, settings, exerciseName, saveRoutine, deleteRoutine, startWorkout, activeWorkout } =
    useStore();
  const toast = useToast();
  const goBack = useGoBack({ name: 'routines' });
  const [picking, setPicking] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const routine = routines.find((r) => r.id === routineId);

  if (!routine) {
    return (
      <div className="stack">
        <PageHeader title="Routine" onBack={goBack} />
        <div className="card">
          <EmptyState
            title="Routine not found"
            action={
              <a className="btn" href="#/routines">
                Back to routines
              </a>
            }
          />
        </div>
      </div>
    );
  }

  const patchExercise = (id: string, patch: Partial<RoutineExercise>) => {
    void saveRoutine({
      ...routine,
      exercises: routine.exercises.map((re) => (re.id === id ? { ...re, ...patch } : re)),
    });
  };

  const removeExercise = (id: string) => {
    void saveRoutine({
      ...routine,
      exercises: routine.exercises.filter((re) => re.id !== id),
    });
  };

  const move = (id: string, direction: -1 | 1) => {
    const index = routine.exercises.findIndex((re) => re.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= routine.exercises.length) return;
    const exercises = [...routine.exercises];
    const [moved] = exercises.splice(index, 1);
    exercises.splice(target, 0, moved!);
    void saveRoutine({ ...routine, exercises });
  };

  const addExercise = (exerciseId: string) => {
    void saveRoutine({
      ...routine,
      exercises: [
        ...routine.exercises,
        {
          id: newId('re-'),
          exerciseId,
          targetSets: 3,
          targetReps: 8,
          restSec: settings.defaultRestSec,
        },
      ],
    });
  };

  const start = async () => {
    if (activeWorkout) {
      toast.show('Finish your current workout first', 'error');
      return;
    }
    await startWorkout({ routineId: routine.id });
    navigate({ name: 'today' });
  };

  const handleDelete = async () => {
    setConfirmDelete(false);
    await deleteRoutine(routine.id);
    toast.show('Routine deleted');
    navigate({ name: 'routines' });
  };

  return (
    <div className="stack stack--loose">
      <PageHeader title={routine.name} subtitle="Routine" onBack={goBack} />

      <section className="card stack">
        <Field label="Name">
          <input
            className="input"
            value={routine.name}
            onChange={(e) => void saveRoutine({ ...routine, name: e.target.value })}
          />
        </Field>
        <Field label="Description" hint="Optional — e.g. which day of the split this is.">
          <input
            className="input"
            value={routine.description ?? ''}
            onChange={(e) => void saveRoutine({ ...routine, description: e.target.value })}
            placeholder="Heavy upper body"
          />
        </Field>
      </section>

      {routine.exercises.length === 0 ? (
        <div className="card">
          <EmptyState
            title="No exercises yet"
            body="Add the movements you want this routine to prefill."
            action={
              <button type="button" className="btn btn--primary" onClick={() => setPicking(true)}>
                <PlusIcon width={16} height={16} />
                Add exercise
              </button>
            }
          />
        </div>
      ) : (
        <div className="stack">
          {routine.exercises.map((re, index) => (
            <section key={re.id} className="card stack stack--tight">
              <div className="row row--between">
                <a className="entry__name truncate" href={`#/exercise/${re.exerciseId}`}>
                  {exerciseName(re.exerciseId)}
                </a>
                <div className="row" style={{ gap: 0 }}>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    disabled={index === 0}
                    onClick={() => move(re.id, -1)}
                    aria-label="Move up"
                  >
                    <ChevronUpIcon width={18} height={18} />
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    disabled={index === routine.exercises.length - 1}
                    onClick={() => move(re.id, 1)}
                    aria-label="Move down"
                  >
                    <ChevronDownIcon width={18} height={18} />
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    onClick={() => removeExercise(re.id)}
                    aria-label="Remove from routine"
                  >
                    <TrashIcon width={16} height={16} />
                  </button>
                </div>
              </div>

              <div className="target-grid">
                <Field label="Sets">
                  <input
                    className="input input--numeric"
                    type="number"
                    min="1"
                    max="20"
                    value={re.targetSets}
                    onChange={(e) =>
                      patchExercise(re.id, {
                        targetSets: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                      })
                    }
                  />
                </Field>
                <Field label="Reps">
                  <input
                    className="input input--numeric"
                    type="number"
                    min="1"
                    max="100"
                    value={re.targetReps}
                    onChange={(e) =>
                      patchExercise(re.id, {
                        targetReps: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                      })
                    }
                  />
                </Field>
                <Field label={`Weight (${settings.units})`}>
                  <input
                    className="input input--numeric"
                    type="number"
                    min="0"
                    step="0.5"
                    placeholder="—"
                    value={
                      re.targetWeightKg === undefined
                        ? ''
                        : formatNumber(fromKg(re.targetWeightKg, settings.units))
                    }
                    onChange={(e) => {
                      const parsed = Number.parseFloat(e.target.value);
                      patchExercise(re.id, {
                        targetWeightKg: Number.isFinite(parsed)
                          ? toKg(parsed, settings.units)
                          : undefined,
                      });
                    }}
                  />
                </Field>
                <Field label="Rest (s)">
                  <input
                    className="input input--numeric"
                    type="number"
                    min="0"
                    step="15"
                    value={re.restSec ?? settings.defaultRestSec}
                    onChange={(e) =>
                      patchExercise(re.id, {
                        restSec: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                      })
                    }
                  />
                </Field>
              </div>
            </section>
          ))}

          <button type="button" className="btn btn--block" onClick={() => setPicking(true)}>
            <PlusIcon width={16} height={16} />
            Add exercise
          </button>
        </div>
      )}

      <div className="stack stack--tight">
        <button
          type="button"
          className="btn btn--primary btn--lg btn--block"
          disabled={routine.exercises.length === 0}
          onClick={() => void start()}
        >
          <PlayIcon width={18} height={18} />
          Start this routine
        </button>
        <button
          type="button"
          className="btn btn--danger btn--block"
          onClick={() => setConfirmDelete(true)}
        >
          <TrashIcon width={16} height={16} />
          Delete routine
        </button>
      </div>

      {picking ? (
        <ExercisePicker onPick={addExercise} onClose={() => setPicking(false)} />
      ) : null}

      {confirmDelete ? (
        <ConfirmDialog
          title="Delete routine"
          message="The routine will be removed. Workouts you already logged from it are not affected."
          confirmLabel="Delete"
          destructive
          onConfirm={() => void handleDelete()}
          onCancel={() => setConfirmDelete(false)}
        />
      ) : null}
    </div>
  );
}
