import { useMemo, useState } from 'react';
import { useStore } from '../store/AppStore.tsx';
import { useGoBack } from '../router.tsx';
import { useToast } from '../components/Toast.tsx';
import { ConfirmDialog } from '../components/Modal.tsx';
import { EmptyState, Field, PageHeader, Stat } from '../components/common.tsx';
import { LineChart } from '../components/Charts.tsx';
import { ScaleIcon, TrashIcon } from '../components/Icons.tsx';
import { formatDate, formatShortDate, fromDateInputValue, toDateInputValue } from '../lib/date.ts';
import { formatNumber, formatWeight, fromKg, toKg } from '../lib/units.ts';

export function BodyPage() {
  const { metrics, settings, upsertMetric, deleteMetric } = useStore();
  const toast = useToast();
  const goBack = useGoBack({ name: 'progress' });

  const [date, setDate] = useState(() => toDateInputValue(Date.now()));
  const [weight, setWeight] = useState('');
  const [bodyFat, setBodyFat] = useState('');
  const [notes, setNotes] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);

  const weightSeries = useMemo(
    () =>
      metrics
        .filter((m) => typeof m.weightKg === 'number' && m.weightKg > 0)
        .map((m) => ({
          x: m.date,
          label: formatShortDate(m.date),
          y: fromKg(m.weightKg!, settings.units),
        })),
    [metrics, settings.units],
  );

  const latest = metrics[metrics.length - 1];
  const first = metrics.find((m) => typeof m.weightKg === 'number');
  const change =
    latest?.weightKg !== undefined && first?.weightKg !== undefined
      ? latest.weightKg - first.weightKg
      : null;

  const submit = async () => {
    const parsedWeight = Number.parseFloat(weight.replace(',', '.'));
    const parsedFat = Number.parseFloat(bodyFat.replace(',', '.'));
    const hasWeight = Number.isFinite(parsedWeight) && parsedWeight > 0;
    const hasFat = Number.isFinite(parsedFat) && parsedFat > 0;

    if (!hasWeight && !hasFat && !notes.trim()) {
      toast.show('Enter a weight, body fat percentage, or a note', 'error');
      return;
    }

    await upsertMetric({
      date: fromDateInputValue(date),
      weightKg: hasWeight ? toKg(parsedWeight, settings.units) : undefined,
      bodyFatPct: hasFat ? parsedFat : undefined,
      notes: notes.trim() || undefined,
    });

    setWeight('');
    setBodyFat('');
    setNotes('');
    toast.show('Entry saved', 'success');
  };

  const handleDelete = async () => {
    if (!deleting) return;
    await deleteMetric(deleting);
    setDeleting(null);
    toast.show('Entry deleted');
  };

  return (
    <div className="stack stack--loose">
      <PageHeader
        title="Body"
        subtitle="Track bodyweight and body fat over time"
        onBack={goBack}
      />

      {metrics.length > 0 ? (
        <div className="stat-grid">
          <Stat
            label="Latest"
            value={
              latest?.weightKg !== undefined
                ? formatWeight(latest.weightKg, settings.units, false)
                : '—'
            }
            unit={latest?.weightKg !== undefined ? settings.units : undefined}
            meta={latest ? formatDate(latest.date) : undefined}
          />
          <Stat
            label="Change"
            value={
              change === null
                ? '—'
                : `${change > 0 ? '+' : ''}${formatNumber(fromKg(change, settings.units))}`
            }
            unit={change === null ? undefined : settings.units}
            meta="Since first entry"
          />
          <Stat
            label="Body fat"
            value={latest?.bodyFatPct !== undefined ? formatNumber(latest.bodyFatPct) : '—'}
            unit={latest?.bodyFatPct !== undefined ? '%' : undefined}
          />
        </div>
      ) : null}

      <section className="card stack">
        <h2 className="card__title">Log an entry</h2>
        <Field label="Date">
          <input
            className="input"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <div className="row" style={{ gap: 'var(--sp-3)', alignItems: 'flex-start' }}>
          <Field label={`Weight (${settings.units})`}>
            <input
              className="input"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              placeholder="—"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
            />
          </Field>
          <Field label="Body fat (%)">
            <input
              className="input"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              max="100"
              placeholder="—"
              value={bodyFat}
              onChange={(e) => setBodyFat(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Notes" hint="One entry per day — logging the same date updates it.">
          <input
            className="input"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Morning, after training"
          />
        </Field>
        <button type="button" className="btn btn--primary btn--block" onClick={() => void submit()}>
          Save entry
        </button>
      </section>

      {weightSeries.length > 0 ? (
        <section className="card stack">
          <h2 className="card__title">Bodyweight</h2>
          <LineChart
            data={weightSeries}
            valueLabel={`Weight (${settings.units})`}
            formatValue={(value) => `${formatNumber(value)} ${settings.units}`}
          />
        </section>
      ) : null}

      {metrics.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<ScaleIcon className="empty__icon" />}
            title="No entries yet"
            body="Log your weight to see a trend line over time."
          />
        </div>
      ) : (
        <section className="card card--flush">
          <div className="list">
            {[...metrics].reverse().map((metric) => (
              <div key={metric.id} className="list__item" style={{ cursor: 'default' }}>
                <div className="list__grow">
                  <div className="list__title">{formatDate(metric.date)}</div>
                  <div className="list__meta">
                    {metric.weightKg !== undefined
                      ? formatWeight(metric.weightKg, settings.units)
                      : null}
                    {metric.weightKg !== undefined && metric.bodyFatPct !== undefined ? ' · ' : ''}
                    {metric.bodyFatPct !== undefined ? `${formatNumber(metric.bodyFatPct)}% bf` : null}
                    {metric.notes ? ` · ${metric.notes}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  onClick={() => setDeleting(metric.id)}
                  aria-label={`Delete entry for ${formatDate(metric.date)}`}
                >
                  <TrashIcon width={16} height={16} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {deleting ? (
        <ConfirmDialog
          title="Delete entry"
          message="This body measurement will be removed."
          confirmLabel="Delete"
          destructive
          onConfirm={() => void handleDelete()}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}
