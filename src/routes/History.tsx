import { useMemo, useState } from 'react';
import { useStore } from '../store/AppStore.tsx';
import { EmptyState, PageHeader, Stat } from '../components/common.tsx';
import { HistoryIcon, SearchIcon } from '../components/Icons.tsx';
import { formatDate, startOfWeek } from '../lib/date.ts';
import { formatDuration, formatVolume } from '../lib/units.ts';
import {
  finishedWorkouts,
  overallStats,
  workoutDurationMs,
  workoutSetCount,
  workoutVolume,
} from '../lib/stats.ts';
import { useDebounced } from '../hooks.ts';
import type { Workout } from '../db/schema.ts';

/** Groups sessions under a week heading so a long log stays scannable. */
function groupByWeek(workouts: Workout[]): { weekStart: number; workouts: Workout[] }[] {
  const groups = new Map<number, Workout[]>();
  for (const workout of workouts) {
    const week = startOfWeek(workout.startedAt);
    const list = groups.get(week);
    if (list) list.push(workout);
    else groups.set(week, [workout]);
  }
  return [...groups.entries()]
    .map(([weekStart, list]) => ({ weekStart, workouts: list }))
    .sort((a, b) => b.weekStart - a.weekStart);
}

export function HistoryPage() {
  const { workouts, settings, exerciseName } = useStore();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounced(query, 150);

  const done = useMemo(() => finishedWorkouts(workouts), [workouts]);
  const stats = useMemo(() => overallStats(workouts), [workouts]);

  const filtered = useMemo(() => {
    const needle = debouncedQuery.trim().toLowerCase();
    if (!needle) return done;
    return done.filter((workout) => {
      if (workout.title.toLowerCase().includes(needle)) return true;
      return workout.entries.some((entry) =>
        exerciseName(entry.exerciseId).toLowerCase().includes(needle),
      );
    });
  }, [done, debouncedQuery, exerciseName]);

  const groups = useMemo(() => groupByWeek(filtered), [filtered]);

  if (done.length === 0) {
    return (
      <div className="stack">
        <PageHeader title="History" />
        <div className="card">
          <EmptyState
            icon={<HistoryIcon className="empty__icon" />}
            title="Nothing logged yet"
            body="Finished workouts show up here with their volume, sets and duration."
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
        title="History"
        subtitle={`${done.length} workout${done.length === 1 ? '' : 's'} logged`}
      />

      <div className="stat-grid">
        <Stat
          label="Total volume"
          value={formatVolume(stats.totalVolume, settings.units, false)}
          unit={settings.units}
        />
        <Stat label="Total sets" value={stats.totalSets.toLocaleString()} />
        <Stat label="Time trained" value={formatDuration(stats.totalDurationMs)} />
        <Stat
          label="Per week"
          value={stats.averageWorkoutsPerWeek.toFixed(1)}
          meta="Average"
        />
      </div>

      <div className="picker__search">
        <SearchIcon className="picker__search-icon" />
        <input
          className="input"
          type="search"
          placeholder="Search by workout or exercise"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ paddingLeft: '2.4rem' }}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState title="No matches" body="Try a different workout or exercise name." />
        </div>
      ) : (
        groups.map((group) => (
          <section key={group.weekStart} className="stack stack--tight">
            <h2 className="text-sm text-subtle" style={{ fontWeight: 650 }}>
              Week of {formatDate(group.weekStart)}
            </h2>
            <div className="card card--flush">
              <div className="list">
                {group.workouts.map((workout) => (
                  <a
                    key={workout.id}
                    className="list__item"
                    href={`#/workout/${workout.id}`}
                  >
                    <div className="list__grow">
                      <div className="list__title truncate">{workout.title}</div>
                      <div className="list__meta">
                        {formatDate(workout.startedAt)} · {workout.entries.length} exercise
                        {workout.entries.length === 1 ? '' : 's'} · {workoutSetCount(workout)} sets
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="list__title tabular text-sm">
                        {formatVolume(workoutVolume(workout), settings.units)}
                      </div>
                      <div className="list__meta tabular">
                        {formatDuration(workoutDurationMs(workout))}
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </section>
        ))
      )}
    </div>
  );
}
