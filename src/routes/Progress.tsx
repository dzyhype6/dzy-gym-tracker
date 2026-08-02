import { useMemo, useState } from 'react';
import { useStore } from '../store/AppStore.tsx';
import { EmptyState, PageHeader, Segmented, Stat } from '../components/common.tsx';
import { BarChart, LineChart, RankedBars } from '../components/Charts.tsx';
import { ChartIcon, FlameIcon, ScaleIcon, TrophyIcon } from '../components/Icons.tsx';
import { muscleGroupLabel } from '../components/ExercisePicker.tsx';
import { formatDate, formatShortDate } from '../lib/date.ts';
import { formatDuration, formatNumber, formatVolume, formatWeight, fromKg } from '../lib/units.ts';
import {
  exerciseHistory,
  mostTrainedExercises,
  overallStats,
  personalRecordsFor,
  volumeByMuscleGroup,
  volumeByWeek,
} from '../lib/stats.ts';

type Range = '4w' | '12w' | '26w';

const RANGE_OPTIONS: { value: Range; label: string }[] = [
  { value: '4w', label: '4 weeks' },
  { value: '12w', label: '12 weeks' },
  { value: '26w', label: '6 months' },
];

const RANGE_WEEKS: Record<Range, number> = { '4w': 4, '12w': 12, '26w': 26 };

export function ProgressPage() {
  const { workouts, exercises, settings, exerciseName } = useStore();
  const [range, setRange] = useState<Range>('12w');
  const [focusId, setFocusId] = useState<string | null>(null);

  const stats = useMemo(() => overallStats(workouts), [workouts]);
  const weeks = RANGE_WEEKS[range];

  const weekly = useMemo(() => volumeByWeek(workouts, weeks), [workouts, weeks]);

  const sinceTs = useMemo(
    () => Date.now() - weeks * 7 * 86_400_000,
    [weeks],
  );
  const byGroup = useMemo(
    () => volumeByMuscleGroup(workouts, exercises, sinceTs),
    [workouts, exercises, sinceTs],
  );

  const topExercises = useMemo(() => mostTrainedExercises(workouts, 6), [workouts]);
  const activeFocusId = focusId ?? topExercises[0]?.exerciseId ?? null;

  const focusHistory = useMemo(
    () => (activeFocusId ? exerciseHistory(activeFocusId, workouts) : []),
    [activeFocusId, workouts],
  );
  const focusPr = useMemo(
    () => (activeFocusId ? personalRecordsFor(activeFocusId, workouts) : null),
    [activeFocusId, workouts],
  );

  if (stats.totalWorkouts === 0) {
    return (
      <div className="stack">
        <PageHeader title="Progress" />
        <div className="card">
          <EmptyState
            icon={<ChartIcon className="empty__icon" />}
            title="No data yet"
            body="Finish a few workouts and your volume trend, muscle-group split and personal records will appear here."
            action={
              <a className="btn btn--primary" href="#/">
                Start a workout
              </a>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="stack stack--loose">
      <PageHeader
        title="Progress"
        subtitle={`${stats.totalWorkouts} workouts · ${formatVolume(stats.totalVolume, settings.units)} lifted`}
        action={
          <a className="btn btn--sm" href="#/body">
            <ScaleIcon width={16} height={16} />
            Body
          </a>
        }
      />

      <div className="stat-grid">
        <Stat
          label="Current streak"
          value={stats.currentStreak}
          unit={stats.currentStreak === 1 ? 'day' : 'days'}
          meta={`Longest ${stats.longestStreak}`}
        />
        <Stat
          label="This week"
          value={formatVolume(stats.volumeThisWeek, settings.units, false)}
          unit={settings.units}
          meta={`${stats.workoutsThisWeek} workout${stats.workoutsThisWeek === 1 ? '' : 's'}`}
        />
        <Stat label="Total sets" value={stats.totalSets.toLocaleString()} />
        <Stat label="Time trained" value={formatDuration(stats.totalDurationMs)} />
      </div>

      <section className="card stack">
        <div className="card__header">
          <h2 className="card__title">Weekly volume</h2>
          <Segmented value={range} options={RANGE_OPTIONS} onChange={setRange} label="Range" />
        </div>
        <BarChart
          data={weekly.map((point) => ({
            label: formatShortDate(point.date),
            fullLabel: `Week of ${formatDate(point.date)}`,
            value: fromKg(point.volume, settings.units),
          }))}
          valueLabel={`Volume (${settings.units})`}
          formatValue={(value) => `${Math.round(value).toLocaleString()} ${settings.units}`}
          emptyMessage="No completed workouts in this range."
        />
      </section>

      <section className="card stack">
        <div className="card__header">
          <h2 className="card__title">Volume by muscle group</h2>
          <span className="text-xs text-subtle">Last {weeks} weeks</span>
        </div>
        <RankedBars
          data={byGroup.map((row) => ({
            label: muscleGroupLabel(row.muscleGroup),
            value: fromKg(row.volume, settings.units),
            meta: `${row.sets} set${row.sets === 1 ? '' : 's'}`,
          }))}
          formatValue={(value) => `${Math.round(value).toLocaleString()} ${settings.units}`}
          emptyMessage="No completed workouts in this range."
        />
      </section>

      {topExercises.length > 0 && activeFocusId ? (
        <section className="card stack">
          <div className="card__header">
            <h2 className="card__title">Strength trend</h2>
          </div>

          <div className="scroll-x">
            {topExercises.map((row) => (
              <button
                key={row.exerciseId}
                type="button"
                className="filter-chip"
                aria-pressed={row.exerciseId === activeFocusId}
                onClick={() => setFocusId(row.exerciseId)}
              >
                {exerciseName(row.exerciseId)}
              </button>
            ))}
          </div>

          <LineChart
            data={focusHistory.map((point) => ({
              x: point.date,
              label: formatShortDate(point.date),
              y: fromKg(point.bestOneRepMax, settings.units),
            }))}
            valueLabel={`Est. 1RM (${settings.units})`}
            formatValue={(value) => `${formatNumber(value)} ${settings.units}`}
            emptyMessage="Not enough sessions for a trend yet."
          />

          {focusPr && focusPr.totalSets > 0 ? (
            <div className="row row--wrap" style={{ gap: 'var(--sp-2)' }}>
              <span className="chip chip--pr">
                <TrophyIcon width={13} height={13} />
                Heaviest {formatWeight(focusPr.maxWeightKg, settings.units)}
              </span>
              <span className="chip">
                Est. 1RM {formatWeight(focusPr.bestOneRepMax, settings.units)}
              </span>
              <span className="chip">{focusPr.totalSets} sets logged</span>
              <a className="chip chip--accent" href={`#/exercise/${activeFocusId}`}>
                Open exercise
              </a>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="card stack stack--tight">
        <div className="row">
          <FlameIcon width={18} height={18} className="text-muted" />
          <h2 className="card__title">Consistency</h2>
        </div>
        <p className="text-sm text-muted">
          You average {stats.averageWorkoutsPerWeek.toFixed(1)} workouts per week. Your longest
          streak is {stats.longestStreak} day{stats.longestStreak === 1 ? '' : 's'}.
        </p>
      </section>
    </div>
  );
}
