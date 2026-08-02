import { useMemo, useState } from 'react';
import { useStore } from '../store/AppStore.tsx';
import { useTicker, useUnloadWarning } from '../hooks.ts';
import { navigate } from '../router.tsx';
import { useToast } from '../components/Toast.tsx';
import { ConfirmDialog, Modal } from '../components/Modal.tsx';
import { ExercisePicker } from '../components/ExercisePicker.tsx';
import { RestTimerBar, useRestTimer } from '../components/RestTimer.tsx';
import { SetRow } from '../components/SetRow.tsx';
import { EmptyState, PageHeader, Stat } from '../components/common.tsx';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  DumbbellIcon,
  ListIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
  TrophyIcon,
} from '../components/Icons.tsx';
import { formatDuration, formatVolume, formatWeight } from '../lib/units.ts';
import { formatRelativeDay } from '../lib/date.ts';
import {
  entryVolume,
  isWorkingSet,
  lastPerformance,
  overallStats,
  workoutSetCount,
  workoutVolume,
} from '../lib/stats.ts';
import type { ID, Workout } from '../db/schema.ts';

export function TodayPage() {
  const store = useStore();
  const { activeWorkout } = store;

  return activeWorkout ? (
    <ActiveWorkout workout={activeWorkout} />
  ) : (
    <StartScreen />
  );
}

/* ---------------------------------------------------------------- start */

function StartScreen() {
  const { routines, workouts, startWorkout, settings } = useStore();
  const stats = useMemo(() => overallStats(workouts), [workouts]);
  const recent = workouts.filter((w) => w.finishedAt).slice(0, 3);

  const begin = async (routineId?: ID) => {
    await startWorkout(routineId ? { routineId } : {});
  };

  return (
    <div className="stack stack--loose">
      <PageHeader
        title="Today"
        subtitle={
          stats.totalWorkouts === 0
            ? 'Log your first session to start tracking.'
            : `${stats.workoutsThisWeek} workout${stats.workoutsThisWeek === 1 ? '' : 's'} this week`
        }
      />

      <button type="button" className="btn btn--primary btn--lg btn--block" onClick={() => begin()}>
        <PlayIcon width={18} height={18} />
        Start empty workout
      </button>

      <section className="stack">
        <div className="row row--between">
          <h2 className="card__title">Routines</h2>
          <a className="btn btn--ghost btn--sm" href="#/routines">
            Manage
          </a>
        </div>
        {routines.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<ListIcon className="empty__icon" />}
              title="No routines yet"
              body="Build a routine to start a session with your exercises and target sets already filled in."
              action={
                <a className="btn" href="#/routines">
                  Create a routine
                </a>
              }
            />
          </div>
        ) : (
          <div className="card card--flush">
            <div className="list">
              {routines.map((routine) => (
                <button
                  key={routine.id}
                  type="button"
                  className="list__item"
                  onClick={() => begin(routine.id)}
                >
                  <div className="list__grow">
                    <div className="list__title">{routine.name}</div>
                    <div className="list__meta">
                      {routine.exercises.length} exercise
                      {routine.exercises.length === 1 ? '' : 's'}
                    </div>
                  </div>
                  <PlayIcon width={18} height={18} className="text-subtle" />
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {stats.totalWorkouts > 0 ? (
        <section className="stack">
          <h2 className="card__title">At a glance</h2>
          <div className="stat-grid">
            <Stat
              label="Streak"
              value={stats.currentStreak}
              unit={stats.currentStreak === 1 ? 'day' : 'days'}
              meta={`Best ${stats.longestStreak}`}
            />
            <Stat label="Workouts" value={stats.totalWorkouts} meta="All time" />
            <Stat
              label="Volume"
              value={formatVolume(stats.volumeThisWeek, settings.units, false)}
              unit={settings.units}
              meta="This week"
            />
          </div>
        </section>
      ) : null}

      {recent.length > 0 ? (
        <section className="stack">
          <div className="row row--between">
            <h2 className="card__title">Recent</h2>
            <a className="btn btn--ghost btn--sm" href="#/history">
              See all
            </a>
          </div>
          <div className="card card--flush">
            <div className="list">
              {recent.map((workout) => (
                <a
                  key={workout.id}
                  className="list__item"
                  href={`#/workout/${workout.id}`}
                >
                  <div className="list__grow">
                    <div className="list__title truncate">{workout.title}</div>
                    <div className="list__meta">
                      {formatRelativeDay(workout.startedAt)} · {workoutSetCount(workout)} sets ·{' '}
                      {formatVolume(workoutVolume(workout), settings.units)}
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

/* --------------------------------------------------------------- active */

function ActiveWorkout({ workout }: { workout: Workout }) {
  const store = useStore();
  const toast = useToast();
  const {
    settings,
    workouts,
    exerciseName,
    addExerciseToWorkout,
    removeExerciseFromWorkout,
    addSet,
    updateSet,
    removeSet,
    reorderWorkoutEntry,
    updateWorkout,
    finishWorkout,
    deleteWorkout,
  } = store;

  const [picking, setPicking] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [removingEntry, setRemovingEntry] = useState<ID | null>(null);

  const now = useTicker(1000);
  const restTimer = useRestTimer(settings.defaultRestSec);
  useUnloadWarning(true);

  const completedSets = workoutSetCount(workout);
  const volume = workoutVolume(workout);
  const elapsed = now - workout.startedAt;

  const handleComplete = (entryId: ID, setId: ID, completed: boolean) => {
    void updateSet(workout.id, entryId, setId, { completed });
    if (completed && settings.autoStartRestTimer) {
      const entry = workout.entries.find((e) => e.id === entryId);
      restTimer.start(entry?.restSec ?? settings.defaultRestSec);
    }
  };

  const handleFinish = async () => {
    setConfirmFinish(false);
    if (completedSets === 0) {
      // Nothing was logged, so there is no session worth keeping.
      await deleteWorkout(workout.id);
      toast.show('Workout discarded — no sets were logged');
      return;
    }
    await finishWorkout(workout.id);
    toast.show('Workout saved', 'success');
    navigate({ name: 'workout', workoutId: workout.id });
  };

  const handleDiscard = async () => {
    setConfirmDiscard(false);
    await deleteWorkout(workout.id);
    toast.show('Workout discarded');
  };

  return (
    <div className="stack stack--loose">
      <PageHeader
        title={workout.title}
        subtitle={
          <span className="tabular">
            {formatDuration(elapsed)} · {completedSets} set{completedSets === 1 ? '' : 's'} ·{' '}
            {formatVolume(volume, settings.units)}
          </span>
        }
        action={
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => setEditingTitle(true)}
          >
            Rename
          </button>
        }
      />

      {restTimer.running ? (
        <RestTimerBar
          remaining={restTimer.remaining}
          total={settings.defaultRestSec}
          onStop={restTimer.stop}
          onExtend={restTimer.extend}
        />
      ) : null}

      {workout.entries.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<DumbbellIcon className="empty__icon" />}
            title="Empty session"
            body="Add your first exercise to start logging sets."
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
          {workout.entries.map((entry, index) => {
            const previous = lastPerformance(entry.exerciseId, workouts, workout.id);
            const entryVol = entryVolume(entry);
            const doneSets = entry.sets.filter(isWorkingSet).length;

            return (
              <section key={entry.id} className="card stack stack--tight">
                <div className="row row--between">
                  <div style={{ minWidth: 0 }}>
                    <a className="entry__name" href={`#/exercise/${entry.exerciseId}`}>
                      {exerciseName(entry.exerciseId)}
                    </a>
                    <div className="list__meta tabular">
                      {doneSets} set{doneSets === 1 ? '' : 's'} ·{' '}
                      {formatVolume(entryVol, settings.units)}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 0 }}>
                    <button
                      type="button"
                      className="btn btn--ghost btn--icon"
                      disabled={index === 0}
                      onClick={() => void reorderWorkoutEntry(workout.id, entry.id, -1)}
                      aria-label="Move exercise up"
                    >
                      <ChevronUpIcon width={18} height={18} />
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--icon"
                      disabled={index === workout.entries.length - 1}
                      onClick={() => void reorderWorkoutEntry(workout.id, entry.id, 1)}
                      aria-label="Move exercise down"
                    >
                      <ChevronDownIcon width={18} height={18} />
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--icon"
                      onClick={() => setRemovingEntry(entry.id)}
                      aria-label="Remove exercise"
                    >
                      <TrashIcon width={16} height={16} />
                    </button>
                  </div>
                </div>

                <div className="set-row set-row--head text-xs text-subtle">
                  <span>Set</span>
                  <span>Previous</span>
                  <span className="text-center">{settings.units}</span>
                  <span className="text-center">Reps</span>
                  <span />
                  <span />
                </div>

                {entry.sets.map((set, setIndex) => {
                  const previousSet = previous?.entry.sets.filter(isWorkingSet)[setIndex];
                  return (
                    <SetRow
                      key={set.id}
                      set={set}
                      index={setIndex}
                      unit={settings.units}
                      previousSummary={
                        previousSet
                          ? `${formatWeight(previousSet.weightKg, settings.units, false)}×${previousSet.reps}`
                          : undefined
                      }
                      onChange={(patch) => void updateSet(workout.id, entry.id, set.id, patch)}
                      onRemove={() => void removeSet(workout.id, entry.id, set.id)}
                      onComplete={(completed) => handleComplete(entry.id, set.id, completed)}
                    />
                  );
                })}

                <button
                  type="button"
                  className="btn btn--sm btn--block"
                  onClick={() => void addSet(workout.id, entry.id)}
                >
                  <PlusIcon width={16} height={16} />
                  Add set
                </button>
              </section>
            );
          })}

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
          onClick={() => setConfirmFinish(true)}
        >
          <TrophyIcon width={18} height={18} />
          Finish workout
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--block"
          onClick={() => setConfirmDiscard(true)}
        >
          Discard
        </button>
      </div>

      {picking ? (
        <ExercisePicker
          onPick={(exerciseId) => void addExerciseToWorkout(workout.id, exerciseId)}
          onClose={() => setPicking(false)}
        />
      ) : null}

      {editingTitle ? (
        <RenameDialog
          initial={workout.title}
          onSave={(title) => {
            void updateWorkout({ ...workout, title });
            setEditingTitle(false);
          }}
          onClose={() => setEditingTitle(false)}
        />
      ) : null}

      {removingEntry ? (
        <ConfirmDialog
          title="Remove exercise"
          message="This removes the exercise and its logged sets from this session."
          confirmLabel="Remove"
          destructive
          onConfirm={() => {
            void removeExerciseFromWorkout(workout.id, removingEntry);
            setRemovingEntry(null);
          }}
          onCancel={() => setRemovingEntry(null)}
        />
      ) : null}

      {confirmFinish ? (
        <ConfirmDialog
          title="Finish workout"
          message={
            completedSets === 0
              ? 'No sets were completed, so this session will be discarded instead of saved.'
              : `Save this session with ${completedSets} completed set${completedSets === 1 ? '' : 's'}? Exercises with no completed sets are dropped.`
          }
          confirmLabel={completedSets === 0 ? 'Discard' : 'Finish'}
          destructive={completedSets === 0}
          onConfirm={() => void handleFinish()}
          onCancel={() => setConfirmFinish(false)}
        />
      ) : null}

      {confirmDiscard ? (
        <ConfirmDialog
          title="Discard workout"
          message="This session and everything logged in it will be deleted. This cannot be undone."
          confirmLabel="Discard"
          destructive
          onConfirm={() => void handleDiscard()}
          onCancel={() => setConfirmDiscard(false)}
        />
      ) : null}
    </div>
  );
}

function RenameDialog({
  initial,
  onSave,
  onClose,
}: {
  initial: string;
  onSave: (title: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(initial);
  const trimmed = value.trim();

  return (
    <Modal
      title="Rename workout"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={trimmed.length === 0}
            onClick={() => onSave(trimmed)}
          >
            Save
          </button>
        </>
      }
    >
      <input
        className="input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Push day"
        aria-label="Workout name"
      />
    </Modal>
  );
}
