/**
 * Settlement API helper tests.
 *
 * The network wrappers are thin — we test the pure helpers (currency
 * formatting, status pill classes) because those drive the visuals the
 * merchant judges trust by.
 */
import { describe, expect, it } from 'vitest';

import {
  formatRupees,
  statusPillClasses,
} from './settlementApi';

describe('formatRupees', () => {
  it('formats a round rupee value in Indian number system', () => {
    expect(formatRupees('100000')).toContain('1,00,000');
  });

  it('formats two decimal places', () => {
    expect(formatRupees('1234.5')).toMatch(/1,234\.50/);
  });

  it('returns em-dash for null / undefined / empty', () => {
    expect(formatRupees(null)).toBe('—');
    expect(formatRupees(undefined)).toBe('—');
    expect(formatRupees('')).toBe('—');
  });

  it('returns em-dash for NaN input', () => {
    expect(formatRupees('not a number')).toBe('—');
  });

  it('accepts numeric input as well as string', () => {
    expect(formatRupees(2500)).toMatch(/2,500/);
  });

  it('handles negative values (carry-forward case)', () => {
    const out = formatRupees('-500');
    expect(out).toMatch(/500/);
    expect(out.startsWith('-') || out.includes('-')).toBe(true);
  });
});

describe('statusPillClasses', () => {
  it('returns emerald for released', () => {
    expect(statusPillClasses('released')).toContain('emerald');
  });

  it('returns rose for held', () => {
    expect(statusPillClasses('held')).toContain('rose');
  });

  it('returns amber for pending', () => {
    expect(statusPillClasses('pending')).toContain('amber');
  });

  it('released and held are mutually distinct colours', () => {
    expect(statusPillClasses('released')).not.toEqual(statusPillClasses('held'));
  });
});
