import { useMemo, useState } from 'react';
import { Modal } from './Modal.tsx';
import { SearchIcon } from './Icons.tsx';
import { useStore } from '../store/AppStore.tsx';
import { useDebounced } from '../hooks.ts';
import { MUSCLE_GROUPS, type Equipment, type ID, type MuscleGroup } from '../db/schema.ts';

const GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  arms: 'Arms',
  legs: 'Legs',
  core: 'Core',
  fullBody: 'Full body',
  cardio: 'Cardio',
};

export function muscleGroupLabel(group: string): string {
  return GROUP_LABELS[group as MuscleGroup] ?? group;
}

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  machine: 'Machine',
  cable: 'Cable',
  bodyweight: 'Bodyweight',
  kettlebell: 'Kettlebell',
  band: 'Band',
  other: 'Other',
};

/**
 * Modal exercise picker with search and muscle-group filtering. Supports adding
 * several exercises in one visit, which is how a session is usually built.
 */
export function ExercisePicker({
  onPick,
  onClose,
  title = 'Add exercise',
  excludeIds = [],
}: {
  onPick: (exerciseId: ID) => void;
  onClose: () => void;
  title?: string;
  excludeIds?: ID[];
}) {
  const { exercises, createExercise } = useStore();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<MuscleGroup | 'all'>('all');
  const [added, setAdded] = useState<ID[]>([]);
  const debouncedQuery = useDebounced(query, 150);

  const excluded = useMemo(() => new Set(excludeIds), [excludeIds]);

  const results = useMemo(() => {
    const needle = debouncedQuery.trim().toLowerCase();
    return exercises.filter((exercise) => {
      if (exercise.archived) return false;
      if (excluded.has(exercise.id)) return false;
      if (group !== 'all' && exercise.muscleGroup !== group) return false;
      if (needle && !exercise.name.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [exercises, debouncedQuery, group, excluded]);

  const trimmedQuery = query.trim();
  const exactMatch = exercises.some(
    (e) => e.name.toLowerCase() === trimmedQuery.toLowerCase(),
  );

  const handlePick = (id: ID) => {
    onPick(id);
    setAdded((prev) => [...prev, id]);
  };

  const handleCreate = async () => {
    const exercise = await createExercise({
      name: trimmedQuery,
      // Inherit the active filter when there is one; the user can refine the
      // rest on the exercise page.
      muscleGroup: group === 'all' ? 'fullBody' : group,
      equipment: 'other',
    });
    handlePick(exercise.id);
    setQuery('');
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn--primary" onClick={onClose}>
          {added.length > 0 ? `Done · ${added.length} added` : 'Done'}
        </button>
      }
    >
      <div className="stack">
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
              {GROUP_LABELS[g]}
            </button>
          ))}
        </div>

        {trimmedQuery && !exactMatch ? (
          <button type="button" className="btn btn--block" onClick={handleCreate}>
            Create “{trimmedQuery}”
          </button>
        ) : null}

        {results.length === 0 ? (
          <p className="text-muted text-sm text-center" style={{ padding: 'var(--sp-6) 0' }}>
            No exercises match.
          </p>
        ) : (
          <ul className="picker__list">
            {results.map((exercise) => {
              const timesAdded = added.filter((id) => id === exercise.id).length;
              return (
                <li key={exercise.id}>
                  <button
                    type="button"
                    className="list__item"
                    onClick={() => handlePick(exercise.id)}
                  >
                    <div className="list__grow">
                      <div className="list__title">{exercise.name}</div>
                      <div className="list__meta">
                        {GROUP_LABELS[exercise.muscleGroup]} ·{' '}
                        {EQUIPMENT_LABELS[exercise.equipment]}
                      </div>
                    </div>
                    {timesAdded > 0 ? (
                      <span className="chip chip--success">
                        Added{timesAdded > 1 ? ` ×${timesAdded}` : ''}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
