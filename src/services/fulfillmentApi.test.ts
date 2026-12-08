/**
 * Tests for the fulfillment UI helpers.
 */
import { describe, expect, it } from 'vitest';

import {
  friendlyLifecycleLabel,
  milestonesForLifecycle,
} from './fulfillmentApi';


describe('milestonesForLifecycle', () => {
  it('returns six steps regardless of state', () => {
    expect(milestonesForLifecycle('delivered')).toHaveLength(6);
    expect(milestonesForLifecycle('awaiting_accept')).toHaveLength(6);
  });

  it('marks earlier milestones reached and current for in-progress state', () => {
    const steps = milestonesForLifecycle('in_transit');
    const reached = steps.filter(s => s.reached).map(s => s.key);
    expect(reached).toEqual(['accepted', 'ready_to_ship', 'awaiting_pickup']);
    const current = steps.find(s => s.current);
    expect(current?.key).toBe('in_transit');
  });

  it('delivered marks all prior reached and delivered as current', () => {
    const steps = milestonesForLifecycle('delivered');
    expect(steps.slice(0, 5).every(s => s.reached)).toBe(true);
    expect(steps[5].current).toBe(true);
  });

  it('non-happy-path states mark nothing reached or current', () => {
    const states = ['cancelled', 'returning', 'exception', 'awaiting_accept'];
    for (const s of states) {
      const steps = milestonesForLifecycle(s);
      expect(steps.every(m => !m.reached && !m.current)).toBe(true);
    }
  });
});


describe('friendlyLifecycleLabel', () => {
  it.each([
    ['awaiting_accept', 'Awaiting seller acceptance'],
    ['delivered', 'Delivered'],
    ['in_transit', 'In transit'],
    ['exception', 'Delivery exception'],
    ['cancelled', 'Cancelled'],
  ])('maps %s -> %s', (state, expected) => {
    expect(friendlyLifecycleLabel(state)).toBe(expected);
  });

  it('falls back to a humanised snake_case for unknown states', () => {
    expect(friendlyLifecycleLabel('something_new_here')).toBe('something new here');
  });
});
