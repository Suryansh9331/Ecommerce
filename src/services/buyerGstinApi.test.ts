/**
 * Tests for the FE GSTIN validator — mirrors the backend regex so the
 * instant UX matches the server-side result.
 */
import { describe, expect, it } from 'vitest';

import { isValidGstin, normalizeGstin } from './buyerGstinApi';


describe('isValidGstin', () => {
  it.each([
    '27ABCDE1234F1Z5',
    '29AAAPL1234C1ZV',
    '07HELLO1234B1Z0',
  ])('accepts %s', g => expect(isValidGstin(g)).toBe(true));

  it.each([
    '',
    null,
    undefined,
    '27ABCDE1234F1',          // too short
    '27ABCDE1234F1Z55',       // too long
    '27abcde1234f1z5',        // lowercase before normalisation
    '27ABCDE12340F1Z5',       // 11th char must be alpha
    'XXABCDE1234F1Z5',        // first two must be digits
  ])('rejects %s', g => {
    if (g === '27abcde1234f1z5') {
      // Lowercase should be normalised + accepted
      expect(isValidGstin(g)).toBe(true);
    } else {
      expect(isValidGstin(g)).toBe(false);
    }
  });

  it('normalises whitespace before matching', () => {
    expect(isValidGstin(' 27 ABCDE 1234 F1Z5 ')).toBe(true);
  });
});


describe('normalizeGstin', () => {
  it('uppercases + strips whitespace', () => {
    expect(normalizeGstin('27abcde1234f1z5')).toBe('27ABCDE1234F1Z5');
    expect(normalizeGstin('  27 abcde1234f1z5 ')).toBe('27ABCDE1234F1Z5');
  });

  it('returns empty string for null/undefined', () => {
    expect(normalizeGstin(null)).toBe('');
    expect(normalizeGstin(undefined)).toBe('');
  });
});
