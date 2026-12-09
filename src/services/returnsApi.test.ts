/**
 * Tests for the returns API bucket classifier.
 *
 * The classifier drives tab filtering on the Returns page. A drift here
 * misroutes rows between Pending / Active / Closed tabs and the merchant
 * loses track of what needs their attention.
 */
import { describe, expect, it } from 'vitest';

import { returnBucketForStatus } from './returnsApi';


describe('returnBucketForStatus', () => {
  it('maps requested -> pending', () => {
    expect(returnBucketForStatus('return_requested')).toBe('pending');
    expect(returnBucketForStatus('RETURN_REQUESTED')).toBe('pending');
  });

  it.each([
    'return_approved',
    'return_received',
    'refund_requested',
    'refund_processing',
  ])('maps %s -> active', status => {
    expect(returnBucketForStatus(status)).toBe('active');
  });

  it.each([
    'return_completed',
    'return_rejected',
    'refunded',
    'partially_refunded',
  ])('maps %s -> closed', status => {
    expect(returnBucketForStatus(status)).toBe('closed');
  });

  it('returns null for non-return statuses', () => {
    expect(returnBucketForStatus('delivered')).toBeNull();
    expect(returnBucketForStatus('shipped')).toBeNull();
    expect(returnBucketForStatus('pending_shipment')).toBeNull();
    expect(returnBucketForStatus('cancelled_by_customer')).toBeNull();
  });

  it('buckets are mutually disjoint', () => {
    const allReturnStatuses = [
      'return_requested',
      'return_approved',
      'return_received',
      'return_completed',
      'return_rejected',
      'refund_requested',
      'refund_processing',
      'refunded',
      'partially_refunded',
    ];
    const seen: Record<string, number> = {};
    for (const s of allReturnStatuses) {
      const bucket = returnBucketForStatus(s);
      if (bucket) seen[bucket] = (seen[bucket] || 0) + 1;
    }
    // Every status must land in exactly one bucket
    expect(Object.values(seen).reduce((a, b) => a + b, 0)).toBe(allReturnStatuses.length);
  });
});
