import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Hand-rolled SVG charts. Every chart here plots one measure, so identity never
 * rides on color: bars and lines use a single hue and categories are labelled
 * directly. Each chart also exposes a table view so the data is reachable
 * without reading the picture.
 */

/** Measures the container so axis text can be drawn at real pixel size. */
function useElementWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setWidth(element.clientWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, width];
}

interface Tooltip {
  x: number;
  y: number;
  title: string;
  value: string;
}

function TooltipBubble({ tooltip, width }: { tooltip: Tooltip; width: number }) {
  // Keep the bubble inside the plot instead of letting it clip at the edges.
  const clampedX = Math.min(Math.max(tooltip.x, 60), Math.max(width - 60, 60));
  return (
    <div
      className="chart__tooltip"
      style={{ left: clampedX, top: Math.max(tooltip.y - 8, 0) }}
      role="presentation"
    >
      <span className="chart__tooltip-title">{tooltip.title}</span>
      <span className="chart__tooltip-value">{tooltip.value}</span>
    </div>
  );
}

function TableToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="btn btn--ghost btn--sm" onClick={onToggle}>
      {open ? 'Hide table' : 'View as table'}
    </button>
  );
}

function DataTable({
  columns,
  rows,
  caption,
}: {
  columns: string[];
  rows: string[][];
  caption: string;
}) {
  return (
    <div className="chart__table-wrap">
      <table className="chart__table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) =>
                j === 0 ? (
                  <th key={j} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={j}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ bar chart */

export interface BarDatum {
  label: string;
  /** Longer label used in the tooltip and table. */
  fullLabel?: string;
  value: number;
}

export function BarChart({
  data,
  height = 180,
  formatValue,
  valueLabel = 'Value',
  emptyMessage = 'No data yet.',
}: {
  data: BarDatum[];
  height?: number;
  formatValue: (value: number) => string;
  valueLabel?: string;
  emptyMessage?: string;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  const max = Math.max(...data.map((d) => d.value), 0);
  const hasData = data.some((d) => d.value > 0);

  const padTop = 8;
  const padBottom = 22;
  const plotHeight = height - padTop - padBottom;
  const gap = 2;
  const barWidth = data.length > 0 && width > 0 ? width / data.length : 0;

  // Label every bar when there is room, otherwise thin them out.
  const labelStride = barWidth >= 34 ? 1 : barWidth >= 22 ? 2 : 3;

  return (
    <div className="chart">
      <div className="chart__plot" ref={ref}>
        {!hasData ? (
          <p className="chart__empty">{emptyMessage}</p>
        ) : width === 0 ? null : (
          <>
            <svg
              width={width}
              height={height}
              role="img"
              aria-label={`${valueLabel} by period. Highest ${formatValue(max)}.`}
              onMouseLeave={() => setHover(null)}
            >
              <line
                x1={0}
                y1={padTop + plotHeight}
                x2={width}
                y2={padTop + plotHeight}
                stroke="var(--chart-grid)"
                strokeWidth={1}
              />
              {data.map((d, i) => {
                const barHeight = max > 0 ? (d.value / max) * plotHeight : 0;
                const x = i * barWidth;
                const y = padTop + plotHeight - barHeight;
                const isHovered = hover === i;
                return (
                  <g key={`${d.label}-${i}`}>
                    {/* Full-height hit target so thin bars stay easy to hover. */}
                    <rect
                      x={x}
                      y={padTop}
                      width={barWidth}
                      height={plotHeight}
                      fill="transparent"
                      onMouseEnter={() => setHover(i)}
                      onFocus={() => setHover(i)}
                      tabIndex={0}
                      role="presentation"
                    />
                    {d.value > 0 ? (
                      <rect
                        x={x + gap / 2}
                        y={y}
                        width={Math.max(barWidth - gap, 1)}
                        height={Math.max(barHeight, 2)}
                        rx={Math.min(4, Math.max(barWidth - gap, 1) / 2)}
                        fill={isHovered ? 'var(--chart-ink)' : 'var(--chart-fill-strong)'}
                        style={{ transition: 'fill 120ms ease' }}
                        pointerEvents="none"
                      />
                    ) : null}
                    {i % labelStride === 0 ? (
                      <text
                        x={x + barWidth / 2}
                        y={height - 6}
                        textAnchor="middle"
                        className="chart__axis-text"
                      >
                        {d.label}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </svg>
            {hover !== null && data[hover] ? (
              <TooltipBubble
                width={width}
                tooltip={{
                  x: hover * barWidth + barWidth / 2,
                  y:
                    padTop +
                    plotHeight -
                    (max > 0 ? (data[hover]!.value / max) * plotHeight : 0),
                  title: data[hover]!.fullLabel ?? data[hover]!.label,
                  value: formatValue(data[hover]!.value),
                }}
              />
            ) : null}
          </>
        )}
      </div>

      {hasData ? (
        <>
          <div className="chart__actions">
            <TableToggle open={showTable} onToggle={() => setShowTable((v) => !v)} />
          </div>
          {showTable ? (
            <DataTable
              caption={`${valueLabel} by period`}
              columns={['Period', valueLabel]}
              rows={data.map((d) => [d.fullLabel ?? d.label, formatValue(d.value)])}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/* ----------------------------------------------------------------- line chart */

export interface LinePoint {
  x: number;
  y: number;
  label: string;
}

export function LineChart({
  data,
  height = 200,
  formatValue,
  valueLabel = 'Value',
  emptyMessage = 'Not enough data yet.',
}: {
  data: LinePoint[];
  height?: number;
  formatValue: (value: number) => string;
  valueLabel?: string;
  emptyMessage?: string;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const padTop = 14;
  const padBottom = 22;
  const padLeft = 4;
  const padRight = 4;
  const plotHeight = height - padTop - padBottom;
  const plotWidth = Math.max(width - padLeft - padRight, 1);

  const values = data.map((d) => d.y);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  // Pad the domain so a flat series doesn't collapse onto the axis.
  const span = rawMax - rawMin;
  const min = span === 0 ? rawMin - 1 : rawMin - span * 0.12;
  const max = span === 0 ? rawMax + 1 : rawMax + span * 0.12;

  const xAt = useCallback(
    (i: number) => padLeft + (data.length <= 1 ? plotWidth / 2 : (i / (data.length - 1)) * plotWidth),
    [data.length, plotWidth],
  );
  const yAt = useCallback(
    (value: number) => padTop + plotHeight - ((value - min) / (max - min)) * plotHeight,
    [max, min, plotHeight],
  );

  const onPointerMove = (event: React.MouseEvent<SVGSVGElement>) => {
    if (data.length === 0 || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relative = event.clientX - rect.left - padLeft;
    const index =
      data.length === 1 ? 0 : Math.round((relative / plotWidth) * (data.length - 1));
    setHover(Math.min(Math.max(index, 0), data.length - 1));
  };

  if (data.length === 0) {
    return (
      <div className="chart">
        <div className="chart__plot" ref={ref}>
          <p className="chart__empty">{emptyMessage}</p>
        </div>
      </div>
    );
  }

  const linePath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${xAt(i)},${yAt(d.y)}`).join(' ');
  const areaPath =
    data.length > 1
      ? `${linePath} L${xAt(data.length - 1)},${padTop + plotHeight} L${xAt(0)},${padTop + plotHeight} Z`
      : '';

  return (
    <div className="chart">
      <div className="chart__plot" ref={ref}>
        {width === 0 ? null : (
          <>
            <svg
              ref={svgRef}
              width={width}
              height={height}
              role="img"
              aria-label={`${valueLabel} over time, from ${formatValue(data[0]!.y)} to ${formatValue(
                data[data.length - 1]!.y,
              )}.`}
              onMouseMove={onPointerMove}
              onMouseLeave={() => setHover(null)}
            >
              <line
                x1={0}
                y1={padTop + plotHeight}
                x2={width}
                y2={padTop + plotHeight}
                stroke="var(--chart-grid)"
                strokeWidth={1}
              />
              {areaPath ? <path d={areaPath} fill="var(--chart-fill)" /> : null}
              <path
                d={linePath}
                fill="none"
                stroke="var(--chart-ink)"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {hover !== null && data[hover] ? (
                <line
                  x1={xAt(hover)}
                  y1={padTop}
                  x2={xAt(hover)}
                  y2={padTop + plotHeight}
                  stroke="var(--chart-axis)"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
              ) : null}
              {data.map((d, i) => {
                const isHovered = hover === i;
                // Only draw every marker when the series is short enough to stay legible.
                if (!isHovered && data.length > 24) return null;
                return (
                  <circle
                    key={i}
                    cx={xAt(i)}
                    cy={yAt(d.y)}
                    r={isHovered ? 5 : 3.5}
                    fill="var(--chart-ink)"
                    stroke="var(--chart-surface)"
                    strokeWidth={2}
                  />
                );
              })}
              <text x={padLeft} y={height - 6} className="chart__axis-text" textAnchor="start">
                {data[0]!.label}
              </text>
              {data.length > 1 ? (
                <text
                  x={width - padRight}
                  y={height - 6}
                  className="chart__axis-text"
                  textAnchor="end"
                >
                  {data[data.length - 1]!.label}
                </text>
              ) : null}
            </svg>
            {hover !== null && data[hover] ? (
              <TooltipBubble
                width={width}
                tooltip={{
                  x: xAt(hover),
                  y: yAt(data[hover]!.y),
                  title: data[hover]!.label,
                  value: formatValue(data[hover]!.y),
                }}
              />
            ) : null}
          </>
        )}
      </div>

      <div className="chart__actions">
        <span className="text-xs text-subtle tabular">
          {formatValue(rawMin)} – {formatValue(rawMax)}
        </span>
        <TableToggle open={showTable} onToggle={() => setShowTable((v) => !v)} />
      </div>
      {showTable ? (
        <DataTable
          caption={`${valueLabel} over time`}
          columns={['Date', valueLabel]}
          rows={data.map((d) => [d.label, formatValue(d.y)])}
        />
      ) : null}
    </div>
  );
}

/* --------------------------------------------------------------- ranked bars */

export interface RankedDatum {
  label: string;
  value: number;
  meta?: string;
}

/** Horizontal ranked bars. Identity comes from the row label, not from color. */
export function RankedBars({
  data,
  formatValue,
  emptyMessage = 'No data yet.',
}: {
  data: RankedDatum[];
  formatValue: (value: number) => string;
  emptyMessage?: string;
}) {
  if (data.length === 0) return <p className="chart__empty">{emptyMessage}</p>;
  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <ul className="ranked">
      {data.map((d) => (
        <li key={d.label} className="ranked__row">
          <div className="ranked__head">
            <span className="ranked__label">{d.label}</span>
            <span className="ranked__value tabular">{formatValue(d.value)}</span>
          </div>
          <div className="ranked__track">
            <div
              className="ranked__fill"
              style={{ width: `${Math.max((d.value / max) * 100, 1.5)}%` }}
            />
          </div>
          {d.meta ? <span className="ranked__meta">{d.meta}</span> : null}
        </li>
      ))}
    </ul>
  );
}
