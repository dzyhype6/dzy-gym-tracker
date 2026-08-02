import type { Unit } from '../db/schema.ts';

const LB_PER_KG = 2.2046226218;

export function kgToLb(kg: number): number {
  return kg * LB_PER_KG;
}

export function lbToKg(lb: number): number {
  return lb / LB_PER_KG;
}

/** Convert a stored kilogram value into the user's display unit. */
export function fromKg(kg: number, unit: Unit): number {
  return unit === 'kg' ? kg : kgToLb(kg);
}

/** Convert a user-entered value in their display unit back to kilograms. */
export function toKg(value: number, unit: Unit): number {
  return unit === 'kg' ? value : lbToKg(value);
}

/**
 * Round for display. Gym weights rarely need more than one decimal, and trailing
 * ".0" is noise on a phone screen.
 */
export function formatNumber(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Number(value.toFixed(decimals));
  return String(rounded);
}

/** e.g. formatWeight(60, 'lb') -> "132.3 lb" */
export function formatWeight(kg: number, unit: Unit, withUnit = true): string {
  const text = formatNumber(fromKg(kg, unit));
  return withUnit ? `${text} ${unit}` : text;
}

/** Volume gets no decimals — it is a large aggregate number. */
export function formatVolume(kg: number, unit: Unit, withUnit = true): string {
  const value = fromKg(kg, unit);
  const text = Math.round(value).toLocaleString();
  return withUnit ? `${text} ${unit}` : text;
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatClock(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
