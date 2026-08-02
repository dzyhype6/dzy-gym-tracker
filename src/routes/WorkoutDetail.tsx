import { useMemo, useState } from 'react';
import { useStore } from '../store/AppStore.tsx';
import { navigate, useGoBack } from '../router.tsx';
import { useToast } from '../components/Toast.tsx';
import { ConfirmDialog } from '../components/Modal.tsx';
import { EmptyState, PageHeader, Stat } from '../components/common.tsx';
import { CopyIcon, TrashIcon, TrophyIcon } from '../components/Icons.tsx';
import { formatDate, formatTime } from '../lib/date.ts';
import { formatDuration, formatVolume, formatWeight } from '../lib/units.ts';
import {
  entryVolume,
  estimateOneRepMax,
  isWorkingSet,
  recordsSetIn,
  workoutDurationMs,
  workoutRepCount,
  workoutSetCount,
  workoutVolume,
} from '../lib/stats.ts';
import type { AchievedRecord } from '../lib/stats.ts';

const RECORD_LABELS: Record<AchievedRecord['kind'], string> = {
  weight: 'Heaviest set',
  oneRepMax: 'Best est. 1RM',
  volume: 'Most volume',
};

export function WorkoutDetailPage({ workoutId }: { workoutId: string }) {
  const store = useStore();
  const toast = useToast();
  const { workouts, settings, exerciseName, deleteWorkout, startWorkout, activeWorkout } = store;
  const goBack = useGoBack({ name: 'history' });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const workout = workouts.find((w) => w.id === workoutId);

  const records = useMemo(
    () => (workout ? recordsSetIn(workout, workouts) : []),
    [workout, workouts],
  );

  if (!workout) {
    return (
      <div className="stack">
        <PageHeader title="Workout" onBack={goBack} />
        <div className="card">
          <EmptyState
            title="Workout not found"
            body="It may have been deleted."
            action={
              <a className="btn" href="#/history">
                Back to history
              </a>
            }
          />
        </div>
      </div>
    );
  }

  const handleDelete = async () => {
    setConfirmDelete(false);
    await deleteWorkout(workout.id);
    toast.show('Workout deleted');
    navigate({ name: 'history' });
  };

  /** Starts a new session pre-loaded with this workout's exercises and numbers. */
  const handleRepeat = async () => {
    if (activeWorkout) {
      toast.show('Finish your current workout first', 'error');
      return;
    }
    const next = await startWorkout({ title: workout.title });
    for (const entry of workout.entries) {
      await store.addExerciseToWorkout(next.id, entry.exerciseId);
    }
    toast.show('Session started from this workout', 'success');
    navigate({ name: 'today' });
  };

  const volume = workoutVolume(workout);
  const duration = workoutDurationMs(workout);

  return (
    <div className="stack stack--loose">
      <PageHeader
        title={workout.title}
        subtitle={`${formatDate(workout.startedAt)} · ${formatTime(workout.startedAt)}`}
        onBack={goBack}
      />

      <div className="stat-grid">
        <Stat
          label="Volume"
          value={formatVolume(volume, settings.units, false)}
          unit={settings.units}
        />
        <Stat label="Sets" value={workoutSetCount(workout)} meta={`${workoutRepCount(workout)} reps`} />
        <Stat label="Duration" value={duration > 0 ? formatDuration(duration) : '—'} />
      </div>

      {records.length > 0 ? (
        <section className="card stack stack--tight">
          <div className="row">
            <TrophyIcon className="text-pr" width={18} height={18} />
            <h2 className="card__title">Records set</h2>
          </div>
          <ul className="record-list">
            {records.map((record, i) => (
              <li key={`${record.exerciseId}-${record.kind}-${i}`} className="record">
                <span className="record__name truncate">{exerciseName(record.exerciseId)}</span>
                <span className="chip chip--pr">{RECORD_LABELS[record.kind]}</span>
                <span className="record__value tabular">
                  {record.kind === 'volume'
                    ? formatVolume(record.value, settings.units)
                    : formatWeight(record.value, settings.units)}
                  {record.previous > 0 ? (
                    <span className="text-subtle text-xs">
                      {' '}
                      from{' '}
                      {record.kind === 'volume'
                        ? formatVolume(record.previous, settings.units)
                        : formatWeight(record.previous, settings.units)}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {workout.entries.length === 0 ? (
        <div className="card">
          <EmptyState title="No exercises logged" />
        </div>
      ) : (
        <div className="stack">
          {workout.entries.map((entry) => {
            const working = entry.sets.filter(isWorkingSet);
            const best = working.reduce(
              (max, s) => Math.max(max, estimateOneRepMax(s.weightKg, s.reps)),
              0,
            );

            return (
              <section key={entry.id} className="card stack stack--tight">
                <div className="row row--between">
                  <a className="entry__name truncate" href={`#/exercise/${entry.exerciseId}`}>
                    {exerciseName(entry.exerciseId)}
                  </a>
                  <span className="text-sm text-muted tabular">
                    {formatVolume(entryVolume(entry), settings.units)}
                  </span>
                </div>

                <ul className="set-summary">
                  {entry.sets.map((set, index) => (
                    <li
                      key={set.id}
                      className={`set-summary__item${set.isWarmup ? ' set-summary__item--warmup' : ''}${
                        set.completed ? '' : ' set-summary__item--skipped'
                      }`}
                    >
                      <span className="set-summary__index">
                        {set.isWarmup ? 'W' : index + 1}
                      </span>
                      <span className="tabular">
                        {formatWeight(set.weightKg, settings.units, false)} × {set.reps}
                      </span>
                      {set.rpe ? <span className="text-xs text-subtle">RPE {set.rpe}</span> : null}
                      {!set.completed ? (
                        <span className="text-xs text-subtle">skipped</span>
                      ) : null}
                    </li>
                  ))}
                </ul>

                {best > 0 ? (
                  <p className="text-xs text-subtle">
                    Best estimated 1RM this session: {formatWeight(best, settings.units)}
                  </p>
                ) : null}

                {entry.notes ? <p className="text-sm text-muted">{entry.notes}</p> : null}
              </section>
            );
          })}
        </div>
      )}

      {workout.notes ? (
        <section className="card">
          <h2 className="card__title">Notes</h2>
          <p className="text-muted text-sm" style={{ marginTop: 'var(--sp-2)' }}>
            {workout.notes}
          </p>
        </section>
      ) : null}

      <div className="stack stack--tight">
        <button type="button" className="btn btn--block" onClick={() => void handleRepeat()}>
          <CopyIcon width={16} height={16} />
          Repeat this workout
        </button>
        <button
          type="button"
          className="btn btn--danger btn--block"
          onClick={() => setConfirmDelete(true)}
        >
          <TrashIcon width={16} height={16} />
          Delete workout
        </button>
      </div>

      {confirmDelete ? (
        <ConfirmDialog
          title="Delete workout"
          message="This session will be removed from your history and from all progress stats. This cannot be undone."
          confirmLabel="Delete"
          destructive
          onConfirm={() => void handleDelete()}
          onCancel={() => setConfirmDelete(false)}
        />
      ) : null}
    </div>
  );
}
