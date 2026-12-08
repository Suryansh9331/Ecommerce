/**
 * Settlement / payout API — merchant + superadmin surfaces.
 *
 * All endpoints are JSON except the PDF statement + the two CSVs, which
 * are returned as blobs the component triggers a browser download on.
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

async function blobOrThrow(resp: Response): Promise<Blob> {
  if (!resp.ok) {
    const body = await resp.json().catch(() => null);
    const msg =
      (body && typeof body === 'object' && 'error' in body && (body as { error: string }).error) ||
      `${resp.status} ${resp.statusText}`;
    throw new Error(msg);
  }
  return resp.blob();
}


export type SettlementStatus = 'pending' | 'released' | 'held';

export interface Settlement {
  settlement_id: number;
  merchant_id: number;
  cycle_date: string;
  gross_collected: string;
  commission: string;
  gst_on_fee: string;
  tcs: string;
  tds: string;
  shipping_deducted: string;
  carry_forward_prev: string;
  net_payable: string;
  status: SettlementStatus;
  released_at: string | null;
  released_by_user_id: number | null;
  bank_reference: string | null;
  notes: string | null;
  created_at: string;
  order_count: number;
  order_lines?: SettlementOrderLine[];
  merchant_business_name?: string;
  merchant_gstin?: string;
}

export interface SettlementOrderLine {
  settlement_order_id: number;
  settlement_id: number;
  order_id: string;
  merchant_id: number;
  invoice_id: number | null;
  delivered_at: string | null;
  payment_method: string | null;
  gross_amount: string;
  commission_pct: string;
  commission_amount: string;
  gst_on_fee: string;
  tcs: string;
  tds: string;
  net_payable: string;
}

export interface Pagination {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface SettlementPreview {
  cycle_date: string;
  order_count: number;
  carry_forward_prev: string;
  gross_collected: string;
  commission: string;
  gst_on_fee: string;
  tcs: string;
  tds: string;
  estimated_net_payable: string;
  orders: Array<{
    order_id: string;
    delivered_at: string;
    payment_method: string | null;
    gross: string;
    commission_pct: string;
    commission: string;
    gst_on_fee: string;
    tcs: string;
    tds: string;
    net: string;
  }>;
}

export interface SettlementAdjustment {
  adjustment_id: number;
  merchant_id: number;
  amount: string;
  reason_code: string;
  description: string;
  applied_to_settlement_id: number | null;
  created_by_user_id: number | null;
  created_at: string;
}

export interface Gstr8JsonEntry {
  gstin: string;
  business_name: string;
  gst_rate_pct: string;
  taxable_supply: string;
  tcs_collected: string;
}

export interface Gstr8JsonResponse {
  month: string;
  generated_at: string;
  entries: Gstr8JsonEntry[];
  totals: {
    taxable_supply: string;
    tcs_collected: string;
  };
  entry_count: number;
}

export interface AdminAlert {
  alert_id: number;
  severity: 'info' | 'warning' | 'critical';
  alert_type: string;
  subject: string;
  message: string;
  related_entity_type: string | null;
  related_entity_id: string | null;
  resolved: boolean;
  resolved_at: string | null;
  created_at: string;
}


// ---------- merchant ----------

export async function listMySettlements(params: {
  page?: number;
  per_page?: number;
  status?: SettlementStatus;
} = {}): Promise<{ settlements: Settlement[]; pagination: Pagination }> {
  const q = new URLSearchParams();
  if (params.page) q.set('page', String(params.page));
  if (params.per_page) q.set('per_page', String(params.per_page));
  if (params.status) q.set('status', params.status);
  const url = `${API_BASE_URL}/api/merchant-dashboard/settlements${q.toString() ? '?' + q : ''}`;
  const resp = await fetch(url, { headers: authHeaders() });
  return jsonOrThrow(resp);
}

export async function getMySettlement(settlementId: number): Promise<Settlement> {
  const resp = await fetch(
    `${API_BASE_URL}/api/merchant-dashboard/settlements/${settlementId}`,
    { headers: authHeaders() }
  );
  return jsonOrThrow(resp);
}

export async function previewMyNextCycle(): Promise<SettlementPreview> {
  const resp = await fetch(
    `${API_BASE_URL}/api/merchant-dashboard/settlements/preview`,
    { headers: authHeaders() }
  );
  return jsonOrThrow(resp);
}

export async function downloadMySettlementPdf(settlementId: number): Promise<void> {
  const resp = await fetch(
    `${API_BASE_URL}/api/merchant-dashboard/settlements/${settlementId}/statement.pdf`,
    { headers: authHeaders() }
  );
  const blob = await blobOrThrow(resp);
  triggerDownload(blob, `settlement-${settlementId}.pdf`);
}


// ---------- admin ----------

export async function adminListSettlements(params: {
  page?: number;
  per_page?: number;
  status?: SettlementStatus;
  merchant_id?: number;
} = {}): Promise<{ settlements: Settlement[]; pagination: Pagination }> {
  const q = new URLSearchParams();
  if (params.page) q.set('page', String(params.page));
  if (params.per_page) q.set('per_page', String(params.per_page));
  if (params.status) q.set('status', params.status);
  if (params.merchant_id) q.set('merchant_id', String(params.merchant_id));
  const url = `${API_BASE_URL}/api/superadmin/settlements${q.toString() ? '?' + q : ''}`;
  const resp = await fetch(url, { headers: authHeaders() });
  return jsonOrThrow(resp);
}

export async function adminGetSettlement(settlementId: number): Promise<Settlement> {
  const resp = await fetch(
    `${API_BASE_URL}/api/superadmin/settlements/${settlementId}`,
    { headers: authHeaders() }
  );
  return jsonOrThrow(resp);
}

export async function adminReleaseSettlement(
  settlementId: number,
  bankReference: string,
  notes?: string
): Promise<Settlement> {
  const resp = await fetch(
    `${API_BASE_URL}/api/superadmin/settlements/${settlementId}/release`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ bank_reference: bankReference, notes }),
    }
  );
  return jsonOrThrow(resp);
}

export async function adminHoldSettlement(
  settlementId: number,
  notes: string
): Promise<Settlement> {
  const resp = await fetch(
    `${API_BASE_URL}/api/superadmin/settlements/${settlementId}/hold`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ notes }),
    }
  );
  return jsonOrThrow(resp);
}

export async function adminUnholdSettlement(settlementId: number): Promise<Settlement> {
  const resp = await fetch(
    `${API_BASE_URL}/api/superadmin/settlements/${settlementId}/unhold`,
    { method: 'POST', headers: authHeaders() }
  );
  return jsonOrThrow(resp);
}

export async function adminRunCycleNow(cycleDate?: string): Promise<{
  cycle_date: string;
  merchants_scanned: number;
  settlements_created: number;
  settlements_skipped_empty: number;
  errors: number;
}> {
  const resp = await fetch(
    `${API_BASE_URL}/api/superadmin/settlements/run-now`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(cycleDate ? { cycle_date: cycleDate } : {}),
    }
  );
  return jsonOrThrow(resp);
}

export async function adminDownloadPendingPayoutsCsv(): Promise<void> {
  const resp = await fetch(
    `${API_BASE_URL}/api/superadmin/settlements/pending-payouts.csv`,
    { headers: authHeaders() }
  );
  const blob = await blobOrThrow(resp);
  triggerDownload(blob, 'pending-payouts.csv');
}

export async function adminFetchGstr8Json(month: string): Promise<Gstr8JsonResponse> {
  const resp = await fetch(
    `${API_BASE_URL}/api/superadmin/settlements/gstr-8/${month}.json`,
    { headers: authHeaders() }
  );
  return jsonOrThrow<Gstr8JsonResponse>(resp);
}

export async function adminDownloadGstr8Json(month: string): Promise<void> {
  const data = await adminFetchGstr8Json(month);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `gstr-8-${month}.json`);
}

export async function adminListAdjustments(params: {
  merchant_id?: number;
  applied?: boolean;
} = {}): Promise<{ adjustments: SettlementAdjustment[] }> {
  const q = new URLSearchParams();
  if (params.merchant_id) q.set('merchant_id', String(params.merchant_id));
  if (params.applied !== undefined) q.set('applied', params.applied ? '1' : '0');
  const url = `${API_BASE_URL}/api/superadmin/settlements/adjustments${q.toString() ? '?' + q : ''}`;
  const resp = await fetch(url, { headers: authHeaders() });
  return jsonOrThrow(resp);
}

export interface Gstr1Response {
  gstin: string;
  fp: string;
  b2b: Array<{ ctin: string; inv: unknown[] }>;
  b2cl: Array<{ pos: string; inv: unknown[] }>;
  b2cs: Array<Record<string, unknown>>;
  _meta: {
    merchant_id: number;
    business_name: string;
    invoice_count: number;
    generated_at: string;
  };
}

export async function adminFetchGstr1Json(
  merchantId: number,
  month: string
): Promise<Gstr1Response> {
  const resp = await fetch(
    `${API_BASE_URL}/api/superadmin/gstr-1/${merchantId}/${month}.json`,
    { headers: authHeaders() }
  );
  return jsonOrThrow<Gstr1Response>(resp);
}

export async function adminDownloadGstr1Json(
  merchantId: number,
  month: string
): Promise<void> {
  const data = await adminFetchGstr1Json(merchantId, month);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `gstr-1-${merchantId}-${month}.json`);
}

export async function adminCreateAdjustment(payload: {
  merchant_id: number;
  amount: number | string;
  reason_code: string;
  description: string;
}): Promise<SettlementAdjustment> {
  const resp = await fetch(
    `${API_BASE_URL}/api/superadmin/settlements/adjustments`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    }
  );
  return jsonOrThrow(resp);
}

export async function adminDownloadGstr8Csv(month: string): Promise<void> {
  // month: "YYYY-MM"
  const resp = await fetch(
    `${API_BASE_URL}/api/superadmin/settlements/gstr-8/${month}.csv`,
    { headers: authHeaders() }
  );
  const blob = await blobOrThrow(resp);
  triggerDownload(blob, `gstr-8-${month}.csv`);
}

export async function adminListAlerts(type?: string): Promise<{ alerts: AdminAlert[] }> {
  const q = type ? `?type=${encodeURIComponent(type)}` : '';
  const resp = await fetch(`${API_BASE_URL}/api/superadmin/alerts${q}`, {
    headers: authHeaders(),
  });
  return jsonOrThrow(resp);
}

export async function adminResolveAlert(alertId: number, notes?: string): Promise<AdminAlert> {
  const resp = await fetch(
    `${API_BASE_URL}/api/superadmin/alerts/${alertId}/resolve`,
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ notes }),
    }
  );
  return jsonOrThrow(resp);
}


// ---------- helpers ----------

/**
 * Trigger a browser-side download for a Blob we received from fetch.
 * Isolated so component code stays declarative.
 */
function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Clean up the object URL in the next tick so Safari can finish the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}


// ---------- UI helpers ----------

export function formatRupees(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const n = typeof value === 'number' ? value : parseFloat(value);
  if (Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(n);
}

export function statusPillClasses(status: SettlementStatus): string {
  switch (status) {
    case 'released':
      return 'bg-emerald-100 text-emerald-800';
    case 'held':
      return 'bg-rose-100 text-rose-800';
    case 'pending':
    default:
      return 'bg-amber-100 text-amber-800';
  }
}
