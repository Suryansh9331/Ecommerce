/**
 * Phase 2 Sprint 5 — per-merchant fulfillment read model.
 *
 * Wraps the single GET endpoint and shapes the result for the UI.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;


export type LifecycleState =
  | 'awaiting_accept'
  | 'accepted'
  | 'ready_to_ship'
  | 'awaiting_pickup'
  | 'in_transit'
  | 'out_for_delivery'
  | 'delivered'
  | 'exception'
  | 'returning'
  | 'cancelled'
  | 'payment_pending';


export interface MerchantLifecycle {
  state: LifecycleState | string;
  shipment_id?: number;
  awb_code?: string | null;
  carrier_name?: string | null;
  label_url?: string | null;
  reverse_awb_code?: string | null;
  last_synced_at?: string | null;
  exception_reason?: string | null;
  actual_delivery_date?: string | null;
}


export interface MerchantBlock {
  merchant_id: number;
  business_name: string | null;
  item_count: number;
  items: Array<{
    order_item_id: number;
    product_name: string;
    quantity: number;
    line_total_inclusive_gst: string;
  }>;
  lifecycle: MerchantLifecycle;
}


export interface OrderFulfillmentView {
  order_id: string;
  order_status: string;
  is_multi_merchant: boolean;
  merchants: MerchantBlock[];
}


export async function getOrderFulfillmentView(orderId: string): Promise<OrderFulfillmentView> {
  const token = localStorage.getItem('access_token');
  const resp = await fetch(`${API_BASE_URL}/api/orders/${orderId}/fulfillment`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const body = await resp.json().catch(() => null);
  if (!resp.ok) {
    const msg =
      (body && typeof body === 'object' && 'error' in body &&
        (body as { error: string }).error) ||
      `${resp.status} ${resp.statusText}`;
    throw new Error(msg);
  }
  return body as OrderFulfillmentView;
}


// -------- UI helpers --------

/**
 * Ordered milestone list for the merchant's pill-progress on the
 * customer tracking page. Uses the lifecycle state the backend returns
 * and marks which steps are reached vs. pending.
 */
export interface Milestone {
  key: string;
  label: string;
  reached: boolean;
  current: boolean;
}

const HAPPY_PATH: Array<{ key: LifecycleState; label: string }> = [
  { key: 'accepted',         label: 'Accepted' },
  { key: 'ready_to_ship',    label: 'Ready to Ship' },
  { key: 'awaiting_pickup',  label: 'Awaiting Pickup' },
  { key: 'in_transit',       label: 'In Transit' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'delivered',        label: 'Delivered' },
];

export function milestonesForLifecycle(state: string): Milestone[] {
  const idx = HAPPY_PATH.findIndex(s => s.key === state);
  if (idx === -1) {
    // Non-happy-path states (returning, cancelled, exception, payment_pending,
    // awaiting_accept) — show none reached, the UI renders a single terminal
    // badge instead.
    return HAPPY_PATH.map(s => ({ ...s, reached: false, current: false }));
  }
  return HAPPY_PATH.map((s, i) => ({
    ...s,
    reached: i < idx,
    current: i === idx,
  }));
}


export function friendlyLifecycleLabel(state: string): string {
  const map: Record<string, string> = {
    awaiting_accept: 'Awaiting seller acceptance',
    accepted: 'Order accepted',
    ready_to_ship: 'Ready to ship',
    awaiting_pickup: 'Awaiting courier pickup',
    in_transit: 'In transit',
    out_for_delivery: 'Out for delivery',
    delivered: 'Delivered',
    exception: 'Delivery exception',
    returning: 'Return in progress',
    cancelled: 'Cancelled',
    payment_pending: 'Payment pending',
  };
  return map[state] || state.replace(/_/g, ' ');
}
