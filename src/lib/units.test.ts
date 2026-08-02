import { describe, expect, it } from 'vitest';
import {
  formatClock,
  formatDuration,
  formatNumber,
  formatVolume,
  formatWeight,
  fromKg,
  kgToLb,
  lbToKg,
  toKg,
} from './units.ts';

describe('conversion', () => {
  it('round-trips kg through lb without drift', () => {
    expect(lbToKg(kgToLb(102.5))).toBeCloseTo(102.5, 10);
  });

  it('converts to and from the display unit', () => {
    expect(fromKg(100, 'kg')).toBe(100);
    expect(fromKg(100, 'lb')).toBeCloseTo(220.462, 3);
    expect(toKg(220.462, 'lb')).toBeCloseTo(100, 3);
    expect(toKg(100, 'kg')).toBe(100);
  });
});

describe('formatting', () => {
  it('drops trailing zeros', () => {
    expect(formatNumber(60)).toBe('60');
    expect(formatNumber(60.5)).toBe('60.5');
    expect(formatNumber(60.44)).toBe('60.4');
  });

  it('survives non-finite input', () => {
    expect(formatNumber(Number.NaN)).toBe('0');
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('0');
  });

  it('formats weights with the unit suffix', () => {
    expect(formatWeight(100, 'kg')).toBe('100 kg');
    expect(formatWeight(100, 'kg', false)).toBe('100');
  });

  it('rounds volume to whole units', () => {
    expect(formatVolume(1234.7, 'kg')).toBe('1,235 kg');
  });

  it('formats durations by magnitude', () => {
    expect(formatDuration(45_000)).toBe('45s');
    expect(formatDuration(125_000)).toBe('2m 5s');
    expect(formatDuration(5_400_000)).toBe('1h 30m');
  });

  it('formats a rest clock as m:ss', () => {
    expect(formatClock(90)).toBe('1:30');
    expect(formatClock(5)).toBe('0:05');
    expect(formatClock(-10)).toBe('0:00');
  });
});
