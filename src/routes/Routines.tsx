import { useState } from 'react';
import { useStore } from '../store/AppStore.tsx';
import { navigate, useGoBack } from '../router.tsx';
import { useToast } from '../components/Toast.tsx';
import { Modal } from '../components/Modal.tsx';
import { EmptyState, PageHeader } from '../components/common.tsx';
import { ListIcon, PlayIcon, PlusIcon } from '../components/Icons.tsx';

export function RoutinesPage() {
  const { routines, createRoutine, startWorkout, activeWorkout, exerciseName } = useStore();
  const toast = useToast();
  const goBack = useGoBack({ name: 'today' });
  const [creating, setCreating] = useState(false);

  const start = async (routineId: string) => {
    if (activeWorkout) {
      toast.show('Finish your current workout first', 'error');
      return;
    }
    await startWorkout({ routineId });
    navigate({ name: 'today' });
  };

  return (
    <div className="stack stack--loose">
      <PageHeader
        title="Routines"
        subtitle="Reusable templates with your exercises and target sets"
        onBack={goBack}
        action={
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => setCreating(true)}
          >
            <PlusIcon width={16} height={16} />
            New
          </button>
        }
      />

      {routines.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<ListIcon className="empty__icon" />}
            title="No routines yet"
            body="A routine saves the exercises and target sets you repeat, so starting a session takes one tap."
            action={
              <button type="button" className="btn btn--primary" onClick={() => setCreating(true)}>
                Create a routine
              </button>
            }
          />
        </div>
      ) : (
        <div className="stack">
          {routines.map((routine) => (
            <section key={routine.id} className="card stack stack--tight">
              <div className="row row--between">
                <div style={{ minWidth: 0 }}>
                  <a className="entry__name" href={`#/routine/${routine.id}`}>
                    {routine.name}
                  </a>
                  <div className="list__meta">
                    {routine.exercises.length} exercise
                    {routine.exercises.length === 1 ? '' : 's'}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  disabled={routine.exercises.length === 0}
                  onClick={() => void start(routine.id)}
                >
                  <PlayIcon width={14} height={14} />
                  Start
                </button>
              </div>

              {routine.exercises.length > 0 ? (
                <ul className="routine-preview">
                  {routine.exercises.slice(0, 5).map((re) => (
                    <li key={re.id} className="truncate">
                      <span className="text-muted">{exerciseName(re.exerciseId)}</span>
                      <span className="text-subtle tabular">
                        {re.targetSets} × {re.targetReps}
                      </span>
                    </li>
                  ))}
                  {routine.exercises.length > 5 ? (
                    <li className="text-subtle">
                      +{routine.exercises.length - 5} more
                    </li>
                  ) : null}
                </ul>
              ) : (
                <p className="text-sm text-subtle">
                  No exercises yet —{' '}
                  <a href={`#/routine/${routine.id}`}>add some</a>.
                </p>
              )}
            </section>
          ))}
        </div>
      )}

      {creating ? (
        <CreateRoutineDialog
          onClose={() => setCreating(false)}
          onCreate={async (name) => {
            const routine = await createRoutine(name);
            setCreating(false);
            navigate({ name: 'routine', routineId: routine.id });
          }}
        />
      ) : null}
    </div>
  );
}

function CreateRoutineDialog({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const trimmed = name.trim();

  return (
    <Modal
      title="New routine"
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
            onClick={() => void onCreate(trimmed)}
          >
            Create
          </button>
        </>
      }
    >
      <input
        className="input"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Push day"
        aria-label="Routine name"
      />
    </Modal>
  );
}
