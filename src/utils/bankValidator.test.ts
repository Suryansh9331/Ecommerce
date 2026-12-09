/**
 * Tests for the FE bank validator — mirrors the backend regex so
 * instant UX matches server-side result on save.
 */
import { describe, expect, it } from 'vitest';

import {
  isValidAccountNumber,
  isValidIfsc,
  normalizeAccountNumber,
  normalizeIfsc,
  validateBankDetails,
} from './bankValidator';


describe('isValidIfsc', () => {
  it.each(['HDFC0001234', 'SBIN0005678', 'YESB0000001', 'ICIC0000ABC'])(
    'accepts %s',
    code => expect(isValidIfsc(code)).toBe(true),
  );

  it.each([
    'HDFC1001234', // 5th char must be 0
    'HDFC000123',  // too short
    'HDFC00012345',// too long
    '1234HDFC567',
    'HDFC-0001234',
    '',
    null,
    undefined,
  ])('rejects %s', code => expect(isValidIfsc(code)).toBe(false));

  it('forgives lowercase + spaces', () => {
    expect(isValidIfsc('hdfc 0001 234')).toBe(true);
    expect(isValidIfsc('  hdfc0001234  ')).toBe(true);
  });
});


describe('isValidAccountNumber', () => {
  it.each(['123456789', '12345678901234', '123456789012345678'])(
    'accepts %s',
    n => expect(isValidAccountNumber(n)).toBe(true),
  );

  it.each([
    '12345678',             // 8 digits
    '1234567890123456789',  // 19 digits
    '12345abcd',
    '',
    null,
    undefined,
  ])('rejects %s', n => expect(isValidAccountNumber(n)).toBe(false));

  it('strips separators (spaces, hyphens)', () => {
    expect(isValidAccountNumber('1234-5678-9012')).toBe(true);
    expect(isValidAccountNumber('1234 5678 9012')).toBe(true);
  });
});


describe('normalize helpers', () => {
  it('normalizeIfsc uppercases and strips all whitespace', () => {
    expect(normalizeIfsc('hdfc 0001 234')).toBe('HDFC0001234');
    expect(normalizeIfsc(null)).toBe('');
  });

  it('normalizeAccountNumber strips spaces and hyphens', () => {
    expect(normalizeAccountNumber('1234-5678')).toBe('12345678');
    expect(normalizeAccountNumber(undefined)).toBe('');
  });
});


describe('validateBankDetails', () => {
  it('returns ok=true for a valid pair', () => {
    const r = validateBankDetails('123456789012', 'HDFC0001234');
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual({});
    expect(r.normalized.account_number).toBe('123456789012');
    expect(r.normalized.ifsc_code).toBe('HDFC0001234');
  });

  it('collects both errors when both are wrong', () => {
    const r = validateBankDetails('abc', 'bad');
    expect(r.ok).toBe(false);
    expect(r.errors.account_number).toBeTruthy();
    expect(r.errors.ifsc_code).toBeTruthy();
  });
});
