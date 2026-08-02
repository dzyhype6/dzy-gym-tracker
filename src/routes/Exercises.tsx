import { useMemo, useState } from 'react';
import { useStore } from '../store/AppStore.tsx';
import { useDebounced } from '../hooks.ts';
import { EmptyState, Field, PageHeader } from '../components/common.tsx';
import { Modal } from '../components/Modal.tsx';
import { ListIcon, PlusIcon, SearchIcon } from '../components/Icons.tsx';
import { EQUIPMENT_LABELS, muscleGroupLabel } from '../components/ExercisePicker.tsx';
import { personalRecordsFor } from '../lib/stats.ts';
import { formatWeight } from '../lib/units.ts';
import {
  EQUIPMENT,
  MUSCLE_GROUPS,
  type Equipment,
  type MuscleGroup,
} from '../db/schema.ts';

export function ExercisesPage() {
  const { exercises, workouts, settings } = useStore();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<MuscleGroup | 'all'>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const debouncedQuery = useDebounced(query, 150);

  const visible = useMemo(() => {
    const needle = debouncedQuery.trim().toLowerCase();
    return exercises.filter((exercise) => {
      if (exercise.archived && !showArchived) return false;
      if (group !== 'all' && exercise.muscleGroup !== group) return false;
      if (needle && !exercise.name.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [exercises, debouncedQuery, group, showArchived]);

  const archivedCount = exercises.filter((e) => e.archived).length;

  return (
    <div className="stack stack--loose">
      <PageHeader
        title="Exercises"
        subtitle={`${exercises.length} in your library`}
        action={
          <button type="button" className="btn btn--primary btn--sm" onClick={() => setCreating(true)}>
            <PlusIcon width={16} height={16} />
            New
          </button>
        }
      />

      <div className="picker__search">
        <SearchIcon className="picker__search-icon" />
        <input
          className="input"
          type="search"
          placeholder="Search exercises"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ paddingLeft: '2.4rem' }}
        />
      </div>

      <div className="scroll-x">
        <button
          type="button"
          className="filter-chip"
          aria-pressed={group === 'all'}
          onClick={() => setGroup('all')}
        >
          All
        </button>
        {MUSCLE_GROUPS.map((g) => (
          <button
            key={g}
            type="button"
            className="filter-chip"
            aria-pressed={group === g}
            onClick={() => setGroup(g)}
          >
            {muscleGroupLabel(g)}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<ListIcon className="empty__icon" />}
            title="No exercises match"
            body="Try clearing the filter, or create a new exercise."
          />
        </div>
      ) : (
        <div className="card card--flush">
          <div className="list">
            {visible.map((exercise) => {
              const pr = personalRecordsFor(exercise.id, workouts);
              return (
                <a
                  key={exercise.id}
                  className="list__item"
                  href={`#/exercise/${exercise.id}`}
                >
                  <div className="list__grow">
                    <div className="list__title truncate">
                      {exercise.name}
                      {exercise.archived ? (
                        <span className="chip" style={{ marginLeft: 'var(--sp-2)' }}>
                          Archived
                        </span>
                      ) : null}
                    </div>
                    <div className="list__meta">
                      {muscleGroupLabel(exercise.muscleGroup)} ·{' '}
                      {EQUIPMENT_LABELS[exercise.equipment]}
                    </div>
                  </div>
                  {pr.maxWeightKg > 0 ? (
                    <span className="chip chip--accent tabular">
                      {formatWeight(pr.maxWeightKg, settings.units)}
                    </span>
                  ) : null}
                </a>
              );
            })}
          </div>
        </div>
      )}

      {archivedCount > 0 ? (
        <label className="checkbox text-sm text-muted">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          Show {archivedCount} archived exercise{archivedCount === 1 ? '' : 's'}
        </label>
      ) : null}

      {creating ? <CreateExerciseDialog onClose={() => setCreating(false)} /> : null}
    </div>
  );
}

function CreateExerciseDialog({ onClose }: { onClose: () => void }) {
  const { createExercise, exercises } = useStore();
  const [name, setName] = useState('');
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup>('chest');
  const [equipment, setEquipment] = useState<Equipment>('barbell');

  const trimmed = name.trim();
  const duplicate = exercises.some((e) => e.name.toLowerCase() === trimmed.toLowerCase());

  const submit = async () => {
    if (!trimmed || duplicate) return;
    await createExercise({ name: trimmed, muscleGroup, equipment });
    onClose();
  };

  return (
    <Modal
      title="New exercise"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!trimmed || duplicate}
            onClick={() => void submit()}
          >
            Create
          </button>
        </>
      }
    >
      <div className="stack">
        <Field
          label="Name"
          hint={duplicate ? 'An exercise with this name already exists.' : undefined}
        >
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Zercher Squat"
          />
        </Field>

        <Field label="Muscle group">
          <select
            className="select"
            value={muscleGroup}
            onChange={(e) => setMuscleGroup(e.target.value as MuscleGroup)}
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
            value={equipment}
            onChange={(e) => setEquipment(e.target.value as Equipment)}
          >
            {EQUIPMENT.map((eq) => (
              <option key={eq} value={eq}>
                {EQUIPMENT_LABELS[eq]}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </Modal>
  );
}
