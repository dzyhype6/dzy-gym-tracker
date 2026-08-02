import { useMemo, useState } from 'react';
import { useStore } from '../store/AppStore.tsx';
import { navigate, useGoBack } from '../router.tsx';
import { useToast } from '../components/Toast.tsx';
import { ConfirmDialog } from '../components/Modal.tsx';
import { EmptyState, Field, PageHeader, Segmented, Stat } from '../components/common.tsx';
import { LineChart } from '../components/Charts.tsx';
import { TrashIcon } from '../components/Icons.tsx';
import { EQUIPMENT_LABELS, muscleGroupLabel } from '../components/ExercisePicker.tsx';
import { exerciseHistory, personalRecordsFor } from '../lib/stats.ts';
import { formatShortDate, formatRelativeDay } from '../lib/date.ts';
import { formatVolume, formatWeight, fromKg, formatNumber } from '../lib/units.ts';
import { EQUIPMENT, MUSCLE_GROUPS, type Equipment, type MuscleGroup } from '../db/schema.ts';

type Metric = 'topSet' | 'oneRepMax' | 'volume';

const METRIC_OPTIONS: { value: Metric; label: string }[] = [
  { value: 'topSet', label: 'Top set' },
  { value: 'oneRepMax', label: 'Est. 1RM' },
  { value: 'volume', label: 'Volume' },
];

export function ExerciseDetailPage({ exerciseId }: { exerciseId: string }) {
  const { exercises, workouts, settings, updateExercise, deleteExercise } = useStore();
  const toast = useToast();
  const goBack = useGoBack({ name: 'exercises' });
  const [metric, setMetric] = useState<Metric>('topSet');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const exercise = exercises.find((e) => e.id === exerciseId);

  const history = useMemo(
    () => (exercise ? exerciseHistory(exercise.id, workouts) : []),
    [exercise, workouts],
  );
  const pr = useMemo(
    () => (exercise ? personalRecordsFor(exercise.id, workouts) : null),
    [exercise, workouts],
  );

  if (!exercise || !pr) {
    return (
      <div className="stack">
        <PageHeader title="Exercise" onBack={goBack} />
        <div className="card">
          <EmptyState
            title="Exercise not found"
            action={
              <a className="btn" href="#/exercises">
                Back to library
              </a>
            }
          />
        </div>
      </div>
    );
  }

  const chartData = history.map((point) => ({
    x: point.date,
    label: formatShortDate(point.date),
    y:
      metric === 'topSet'
        ? fromKg(point.topSetWeightKg, settings.units)
        : metric === 'oneRepMax'
          ? fromKg(point.bestOneRepMax, settings.units)
          : fromKg(point.volume, settings.units),
  }));

  const handleDelete = async () => {
    setConfirmDelete(false);
    const outcome = await deleteExercise(exercise.id);
    toast.show(
      outcome === 'archived'
        ? 'Archived — it is used in logged workouts, so history stays intact'
        : 'Exercise deleted',
    );
    navigate({ name: 'exercises' });
  };

  return (
    <div className="stack stack--loose">
      <PageHeader
        title={exercise.name}
        subtitle={`${muscleGroupLabel(exercise.muscleGroup)} · ${EQUIPMENT_LABELS[exercise.equipment]}`}
        onBack={goBack}
      />

      {pr.totalSets === 0 ? (
        <div className="card">
          <EmptyState
            title="Not trained yet"
            body="Log this exercise in a workout and your records and progress chart will appear here."
          />
        </div>
      ) : (
        <>
          <div className="stat-grid">
            <Stat
              label="Heaviest"
              value={formatWeight(pr.maxWeightKg, settings.units, false)}
              unit={settings.units}
              meta={`for ${pr.maxWeightReps} rep${pr.maxWeightReps === 1 ? '' : 's'}`}
            />
            <Stat
              label="Est. 1RM"
              value={formatWeight(pr.bestOneRepMax, settings.units, false)}
              unit={settings.units}
              meta="Best"
            />
            <Stat
              label="Best session"
              value={formatVolume(pr.bestSessionVolume, settings.units, false)}
              unit={settings.units}
              meta="Volume"
            />
            <Stat
              label="Sessions"
              value={history.length}
              meta={
                pr.lastPerformedAt ? `Last ${formatRelativeDay(pr.lastPerformedAt)}` : undefined
              }
            />
          </div>

          <section className="card stack">
            <div className="card__header">
              <h2 className="card__title">Progress</h2>
              <Segmented
                value={metric}
                options={METRIC_OPTIONS}
                onChange={setMetric}
                label="Chart metric"
              />
            </div>
            <LineChart
              data={chartData}
              valueLabel={METRIC_OPTIONS.find((o) => o.value === metric)?.label ?? 'Value'}
              formatValue={(value) =>
                metric === 'volume'
                  ? `${Math.round(value).toLocaleString()} ${settings.units}`
                  : `${formatNumber(value)} ${settings.units}`
              }
              emptyMessage="Log this exercise to see progress."
            />
          </section>

          <section className="card stack stack--tight">
            <h2 className="card__title">Session history</h2>
            <ul className="record-list">
              {[...history].reverse().map((point) => (
                <li key={point.workoutId} className="record">
                  <a className="record__name" href={`#/workout/${point.workoutId}`}>
                    {formatRelativeDay(point.date)}
                  </a>
                  <span className="text-sm text-muted tabular">
                    {point.setCount} × · top {formatWeight(point.topSetWeightKg, settings.units)}
                  </span>
                  <span className="record__value tabular text-sm">
                    {formatVolume(point.volume, settings.units)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <section className="card stack">
        <h2 className="card__title">Details</h2>
        <Field label="Name">
          <input
            className="input"
            value={exercise.name}
            onChange={(e) => void updateExercise({ ...exercise, name: e.target.value })}
          />
        </Field>
        <Field label="Muscle group">
          <select
            className="select"
            value={exercise.muscleGroup}
            onChange={(e) =>
              void updateExercise({ ...exercise, muscleGroup: e.target.value as MuscleGroup })
            }
          >
            {MUSCLE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {muscleGroupLabel(g)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Equipment">
          <select
            className="select"
            value={exercise.equipment}
            onChange={(e) =>
              void updateExercise({ ...exercise, equipment: e.target.value as Equipment })
            }
          >
            {EQUIPMENT.map((eq) => (
              <option key={eq} value={eq}>
                {EQUIPMENT_LABELS[eq]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Notes" hint="Cues, setup, or anything worth remembering.">
          <textarea
            className="textarea"
            value={exercise.notes ?? ''}
            onChange={(e) => void updateExercise({ ...exercise, notes: e.target.value })}
            placeholder="Pause on the chest, elbows at 45°…"
          />
        </Field>

        {exercise.archived ? (
          <button
            type="button"
            className="btn"
            onClick={() => void updateExercise({ ...exercise, archived: false })}
          >
            Restore to library
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => setConfirmDelete(true)}
          >
            <TrashIcon width={16} height={16} />
            Delete exercise
          </button>
        )}
      </section>

      {confirmDelete ? (
        <ConfirmDialog
          title="Delete exercise"
          message={
            pr.totalSets > 0
              ? 'This exercise appears in logged workouts, so it will be archived instead of deleted — your history stays intact.'
              : 'This exercise will be removed from your library.'
          }
          confirmLabel={pr.totalSets > 0 ? 'Archive' : 'Delete'}
          destructive
          onConfirm={() => void handleDelete()}
          onCancel={() => setConfirmDelete(false)}
        />
      ) : null}
    </div>
  );
}
