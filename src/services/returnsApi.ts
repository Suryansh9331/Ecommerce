/**
 * Phase 2 Sprint 4 — return workflow API wrappers.
 *
 * Covers merchant actions (approve / reject / receive / complete / list)
 * and the buyer-side "request return" endpoint.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;


function authHeaders(): HeadersInit {
  const token = localStorage.getItem('access_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function jsonOrThrow<T>(resp: Response): Promise<T> {
  const body = await resp.json().catch(() => null);
  if (!resp.ok) {
    const msg =
      (body && typeof body === 'object' && 'error' in body && (body as { error: string }).error) ||
      `${resp.status} ${resp.statusText}`;
    throw new Error(msg);
  }
  return body as T;
}


export interface ReturnOrder {
  order_id: string;
  order_status: string;
  order_date: string;
  total_amount: string;
  currency: string;
  items: Array<{
    order_item_id: number;
    product_name_at_purchase: string;
    quantity: number;
    line_item_total_inclusive_gst: string;
  }>;
  status_history?: Array<{
    history_id: number;
    status: string;
    changed_at: string | null;
    notes: string | null;
  }>;
}

export interface ReturnListResponse {
  returns: ReturnOrder[];
  pagination: {
    page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface ApproveReturnResponse {
  order_id: string;
  order_status: string;
  reverse_pickup: {
    success?: boolean;
    awb_code?: string;
    error?: string;
  } | null;
}


export async function listMyReturns(page = 1, per_page = 50): Promise<ReturnListResponse> {
  const resp = await fetch(
    `${API_BASE_URL}/api/merchant-dashboard/returns?page=${page}&per_page=${per_page}`,
    { headers: authHeaders() }
  );
  return jsonOrThrow(resp);
}

export async function approveReturn(
  orderId: string,
  triggerPickup = true
): Promise<ApproveReturnResponse> {
  const resp = await fetch(
    `${API_BASE_URL}/api/merchant-dashboard/orders/${orderId}/return/approve`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ trigger_pickup: triggerPickup }),
    }
  );
  return jsonOrThrow(resp);
}

export async function rejectReturn(orderId: string, reason: string): Promise<ReturnOrder> {
  const resp = await fetch(
    `${API_BASE_URL}/api/merchant-dashboard/orders/${orderId}/return/reject`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ reason }),
    }
  );
  return jsonOrThrow(resp);
}

export async function markReturnReceived(orderId: string, notes?: string): Promise<ReturnOrder> {
  const resp = await fetch(
    `${API_BASE_URL}/api/merchant-dashboard/orders/${orderId}/return/receive`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ notes }),
    }
  );
  return jsonOrThrow(resp);
}

export async function completeReturn(
  orderId: string,
  refundInitiated = true
): Promise<ReturnOrder> {
  const resp = await fetch(
    `${API_BASE_URL}/api/merchant-dashboard/orders/${orderId}/return/complete`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ refund_initiated: refundInitiated }),
    }
  );
  return jsonOrThrow(resp);
}


// -------- buyer --------

export async function buyerRequestReturn(
  orderId: string,
  reason: string
): Promise<{ order_id: string; order_status: string; reason: string }> {
  const resp = await fetch(
    `${API_BASE_URL}/api/orders/${orderId}/return/request`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ reason }),
    }
  );
  return jsonOrThrow(resp);
}


// -------- helpers --------

export function returnBucketForStatus(status: string): 'pending' | 'active' | 'closed' | null {
  const s = status.toLowerCase();
  if (s === 'return_requested') return 'pending';
  if (['return_approved', 'return_received', 'refund_requested', 'refund_processing'].includes(s)) {
    return 'active';
  }
  if (['return_completed', 'return_rejected', 'refunded', 'partially_refunded'].includes(s)) {
    return 'closed';
  }
  return null;
}
