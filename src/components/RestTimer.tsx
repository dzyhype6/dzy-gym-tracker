import { useCallback, useEffect, useRef, useState } from 'react';
import { CloseIcon, PlusIcon, TimerIcon } from './Icons.tsx';
import { formatClock } from '../lib/units.ts';

/**
 * Countdown between sets. Timing is derived from a wall-clock deadline rather
 * than by decrementing a counter, so the timer stays accurate when a phone
 * throttles background tabs.
 */
export function useRestTimer(defaultSeconds: number) {
  const [deadline, setDeadline] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);
  const notifiedRef = useRef(false);

  const start = useCallback(
    (seconds = defaultSeconds) => {
      if (seconds <= 0) return;
      notifiedRef.current = false;
      setDeadline(Date.now() + seconds * 1000);
      setRemaining(seconds);
    },
    [defaultSeconds],
  );

  const stop = useCallback(() => {
    setDeadline(null);
    setRemaining(0);
  }, []);

  const extend = useCallback((seconds: number) => {
    setDeadline((prev) => (prev === null ? null : prev + seconds * 1000));
  }, []);

  useEffect(() => {
    if (deadline === null) return;

    const tick = () => {
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0 && !notifiedRef.current) {
        notifiedRef.current = true;
        // A short vibration is the only alert that works with a phone in a pocket.
        navigator.vibrate?.([120, 60, 120]);
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [deadline]);

  return { running: deadline !== null, remaining, start, stop, extend };
}

export function RestTimerBar({
  remaining,
  total,
  onStop,
  onExtend,
}: {
  remaining: number;
  total: number;
  onStop: () => void;
  onExtend: (seconds: number) => void;
}) {
  const done = remaining === 0;
  const progress = total > 0 ? Math.min(1, (total - remaining) / total) : 1;

  return (
    <div className={`rest-bar${done ? ' rest-bar--done' : ''}`} role="status" aria-live="polite">
      <div className="rest-bar__progress" style={{ transform: `scaleX(${progress})` }} />
      <div className="rest-bar__content">
        <TimerIcon />
        <span className="rest-bar__time tabular">{formatClock(remaining)}</span>
        <span className="rest-bar__label">{done ? 'Rest complete' : 'Resting'}</span>
        <div className="spacer" />
        <button type="button" className="btn btn--sm btn--ghost" onClick={() => onExtend(30)}>
          <PlusIcon width={14} height={14} />
          30s
        </button>
        <button type="button" className="btn btn--ghost btn--icon" onClick={onStop}>
          <CloseIcon />
          <span className="sr-only">Dismiss rest timer</span>
        </button>
      </div>
    </div>
  );
}
