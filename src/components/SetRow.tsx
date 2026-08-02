import { useEffect, useState } from 'react';
import { CheckIcon, TrashIcon } from './Icons.tsx';
import { formatNumber, fromKg, toKg } from '../lib/units.ts';
import type { SetEntry, Unit } from '../db/schema.ts';

/**
 * One logged set. Weight is held as local text while editing so the field
 * doesn't fight the user mid-typing (e.g. clearing it to type a new number),
 * and is converted to kilograms on commit.
 */
export function SetRow({
  set,
  index,
  unit,
  previousSummary,
  onChange,
  onRemove,
  onComplete,
}: {
  set: SetEntry;
  index: number;
  unit: Unit;
  previousSummary?: string;
  onChange: (patch: Partial<SetEntry>) => void;
  onRemove: () => void;
  onComplete: (completed: boolean) => void;
}) {
  const [weightText, setWeightText] = useState(() =>
    set.weightKg === 0 ? '' : formatNumber(fromKg(set.weightKg, unit)),
  );
  const [repsText, setRepsText] = useState(() => (set.reps === 0 ? '' : String(set.reps)));

  // Re-sync when the unit changes or the row is reused for a different set.
  useEffect(() => {
    setWeightText(set.weightKg === 0 ? '' : formatNumber(fromKg(set.weightKg, unit)));
  }, [set.id, set.weightKg, unit]);

  useEffect(() => {
    setRepsText(set.reps === 0 ? '' : String(set.reps));
  }, [set.id, set.reps]);

  const commitWeight = (text: string) => {
    const parsed = Number.parseFloat(text.replace(',', '.'));
    onChange({ weightKg: Number.isFinite(parsed) && parsed >= 0 ? toKg(parsed, unit) : 0 });
  };

  const commitReps = (text: string) => {
    const parsed = Number.parseInt(text, 10);
    onChange({ reps: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0 });
  };

  const canComplete = set.reps > 0 || set.weightKg > 0;

  return (
    <div className={`set-row${set.completed ? ' set-row--done' : ''}`}>
      <button
        type="button"
        className={`set-row__index${set.isWarmup ? ' set-row__index--warmup' : ''}`}
        onClick={() => onChange({ isWarmup: !set.isWarmup })}
        title={set.isWarmup ? 'Warm-up set — tap to make it a working set' : 'Tap to mark as warm-up'}
      >
        {set.isWarmup ? 'W' : index + 1}
      </button>

      <span className="set-row__previous text-xs text-subtle truncate">
        {previousSummary ?? '—'}
      </span>

      <input
        className="input input--numeric"
        type="number"
        inputMode="decimal"
        step="0.5"
        min="0"
        placeholder="0"
        aria-label={`Set ${index + 1} weight in ${unit}`}
        value={weightText}
        onChange={(e) => setWeightText(e.target.value)}
        onBlur={(e) => commitWeight(e.target.value)}
      />

      <input
        className="input input--numeric"
        type="number"
        inputMode="numeric"
        step="1"
        min="0"
        placeholder="0"
        aria-label={`Set ${index + 1} reps`}
        value={repsText}
        onChange={(e) => setRepsText(e.target.value)}
        onBlur={(e) => commitReps(e.target.value)}
      />

      <button
        type="button"
        className={`set-row__check${set.completed ? ' set-row__check--done' : ''}`}
        onClick={() => {
          // Commit any in-flight text before the set is marked done.
          commitWeight(weightText);
          commitReps(repsText);
          onComplete(!set.completed);
        }}
        disabled={!set.completed && !canComplete}
        aria-pressed={set.completed}
        aria-label={`Mark set ${index + 1} ${set.completed ? 'incomplete' : 'complete'}`}
      >
        <CheckIcon width={18} height={18} />
      </button>

      <button
        type="button"
        className="btn btn--ghost btn--icon set-row__remove"
        onClick={onRemove}
        aria-label={`Delete set ${index + 1}`}
      >
        <TrashIcon width={16} height={16} />
      </button>
    </div>
  );
}
