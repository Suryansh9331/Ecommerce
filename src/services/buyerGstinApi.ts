/**
 * Phase 2 Sprint 6 — buyer GSTIN capture on an order.
 *
 * Buyers attach their GSTIN post-placement (or at checkout; your choice)
 * so the invoice can be reported B2B in GSTR-1 and the buyer claims input
 * tax credit.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;


const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;


export function normalizeGstin(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidGstin(raw: string | null | undefined): boolean {
  const s = normalizeGstin(raw);
  return !!s && GSTIN_REGEX.test(s);
}


export interface BuyerGstinResponse {
  order_id: string;
  buyer_gstin: string;
  locked: boolean;
}

export async function setBuyerGstin(
  orderId: string,
  gstin: string
): Promise<BuyerGstinResponse> {
  const token = localStorage.getItem('access_token');
  const resp = await fetch(
    `${API_BASE_URL}/api/orders/${orderId}/buyer-gstin`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ gstin: normalizeGstin(gstin) }),
    }
  );
  const body = await resp.json().catch(() => null);
  if (!resp.ok) {
    const msg =
      (body && typeof body === 'object' && 'error' in body &&
        (body as { error: string }).error) ||
      `${resp.status} ${resp.statusText}`;
    throw new Error(msg);
  }
  return body as BuyerGstinResponse;
}
