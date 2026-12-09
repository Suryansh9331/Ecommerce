/**
 * Superadmin settlement console.
 *
 * Minimal first-pass UI: list pending/released settlements, download the
 * bulk-NEFT CSV, mark a settlement released with the NEFT UTR, download
 * the monthly GSTR-8 CSV for the CA, and review unresolved admin alerts.
 *
 * Deliberately NOT a dashboard with charts — ops asked for "what do I
 * need to pay this week?" first. Charts come later.
 */
import React, { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  ArrowDownTrayIcon,
  ArrowPathIcon,
  BellAlertIcon,
  CheckCircleIcon,
  NoSymbolIcon,
  PlayCircleIcon,
} from '@heroicons/react/24/outline';

import {
  AdminAlert,
  Settlement,
  SettlementStatus,
  adminCreateAdjustment,
  adminDownloadGstr1Json,
  adminDownloadGstr8Csv,
  adminDownloadGstr8Json,
  adminDownloadPendingPayoutsCsv,
  adminHoldSettlement,
  adminListAlerts,
  adminListSettlements,
  adminReleaseSettlement,
  adminResolveAlert,
  adminRunCycleNow,
  adminUnholdSettlement,
  formatRupees,
  statusPillClasses,
} from '../../services/settlementApi';


const Settlements: React.FC = () => {
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [alerts, setAlerts] = useState<AdminAlert[]>([]);
  const [statusFilter, setStatusFilter] = useState<SettlementStatus>('pending');
  const [loading, setLoading] = useState(true);
  const [runningCycle, setRunningCycle] = useState(false);

  // Release modal state
  const [releaseFor, setReleaseFor] = useState<Settlement | null>(null);
  const [bankRef, setBankRef] = useState('');
  const [releaseBusy, setReleaseBusy] = useState(false);

  // Adjustment modal state
  const [adjustFor, setAdjustFor] = useState<Settlement | null>(null);
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('refund_clawback');
  const [adjDescription, setAdjDescription] = useState('');
  const [adjBusy, setAdjBusy] = useState(false);

  // GSTR-8 month input (defaults to previous month, filable in current month)
  const defaultMonth = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  })();
  const [gstr8Month, setGstr8Month] = useState(defaultMonth);

  // GSTR-1 per-merchant inputs
  const [gstr1MerchantId, setGstr1MerchantId] = useState('');
  const [gstr1Month, setGstr1Month] = useState(defaultMonth);

  const loadAll = async () => {
    setLoading(true);
    const [list, al] = await Promise.allSettled([
      adminListSettlements({ per_page: 100, status: statusFilter }),
      adminListAlerts(),
    ]);
    if (list.status === 'fulfilled') setSettlements(list.value.settlements);
    else toast.error(list.reason instanceof Error ? list.reason.message : 'Failed to load settlements');
    if (al.status === 'fulfilled') setAlerts(al.value.alerts);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleRunCycle = async () => {
    if (!confirm('Run settlement cycle now? Generates pending settlements for all merchants.')) return;
    setRunningCycle(true);
    try {
      const r = await adminRunCycleNow();
      toast.success(`Created ${r.settlements_created} settlements · ${r.errors} errors`);
      await loadAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Run failed');
    } finally {
      setRunningCycle(false);
    }
  };

  const handleRelease = async () => {
    if (!releaseFor) return;
    if (!/^[A-Za-z0-9-]{6,}$/.test(bankRef.trim())) {
      toast.error('Enter a valid NEFT UTR (6+ alphanumeric chars)');
      return;
    }
    setReleaseBusy(true);
    try {
      await adminReleaseSettlement(releaseFor.settlement_id, bankRef.trim());
      toast.success(`Settlement ${releaseFor.settlement_id} released`);
      setReleaseFor(null);
      setBankRef('');
      await loadAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Release failed');
    } finally {
      setReleaseBusy(false);
    }
  };

  const handleHold = async (s: Settlement) => {
    const notes = prompt('Reason for holding this settlement:');
    if (!notes || !notes.trim()) return;
    try {
      await adminHoldSettlement(s.settlement_id, notes.trim());
      toast.success('Held');
      await loadAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Hold failed');
    }
  };

  const handleUnhold = async (s: Settlement) => {
    try {
      await adminUnholdSettlement(s.settlement_id);
      toast.success('Un-held');
      await loadAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Un-hold failed');
    }
  };

  const handleCreateAdjustment = async () => {
    if (!adjustFor) return;
    const amtNum = parseFloat(adjAmount);
    if (Number.isNaN(amtNum) || amtNum === 0) {
      toast.error('Enter a non-zero signed amount (negative = claw-back)');
      return;
    }
    if (!adjDescription.trim()) {
      toast.error('Description is required');
      return;
    }
    setAdjBusy(true);
    try {
      await adminCreateAdjustment({
        merchant_id: adjustFor.merchant_id,
        amount: adjAmount,
        reason_code: adjReason,
        description: adjDescription.trim(),
      });
      toast.success(
        `Adjustment of ${formatRupees(adjAmount)} queued for merchant ${
          adjustFor.merchant_business_name || adjustFor.merchant_id
        } — applies on next cycle`
      );
      setAdjustFor(null);
      setAdjAmount('');
      setAdjDescription('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Adjustment failed');
    } finally {
      setAdjBusy(false);
    }
  };

  const handleResolveAlert = async (a: AdminAlert) => {
    const notes = prompt('Resolution notes (optional):') || undefined;
    try {
      await adminResolveAlert(a.alert_id, notes);
      toast.success('Alert resolved');
      await loadAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Resolve failed');
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6">
      {/* Header + actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">Settlements</h1>
          <p className="text-sm text-gray-500">Payout cycle management & GSTR-8 export</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleRunCycle}
            disabled={runningCycle}
            className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
            data-testid="run-cycle-btn"
          >
            <PlayCircleIcon className="h-4 w-4" />
            {runningCycle ? 'Running…' : 'Run cycle now'}
          </button>
          <button
            onClick={() => adminDownloadPendingPayoutsCsv().catch(e =>
              toast.error(e instanceof Error ? e.message : 'Download failed')
            )}
            className="inline-flex items-center gap-1 rounded-md bg-primary-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-700"
            data-testid="payouts-csv-btn"
          >
            <ArrowDownTrayIcon className="h-4 w-4" />
            Pending payouts CSV
          </button>
        </div>
      </div>

      {/* GSTR-8 export */}
      <div className="rounded-lg border border-gray-200 bg-white p-4" data-testid="gstr8-panel">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-gray-900">GSTR-8 (TCS) monthly export:</span>
          <input
            type="month"
            value={gstr8Month}
            onChange={e => setGstr8Month(e.target.value)}
            className="rounded-md border-gray-300 text-sm focus:border-primary-500 focus:ring-primary-500"
            data-testid="gstr8-month-input"
          />
          <button
            onClick={() =>
              adminDownloadGstr8Csv(gstr8Month).catch(e =>
                toast.error(e instanceof Error ? e.message : 'Download failed')
              )
            }
            className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            data-testid="gstr8-download-btn"
          >
            <ArrowDownTrayIcon className="h-4 w-4" />
            CSV (summary)
          </button>
          <button
            onClick={() =>
              adminDownloadGstr8Json(gstr8Month).catch(e =>
                toast.error(e instanceof Error ? e.message : 'Download failed')
              )
            }
            className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            data-testid="gstr8-json-download-btn"
          >
            <ArrowDownTrayIcon className="h-4 w-4" />
            JSON (rate-wise, for filing)
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-2">
          JSON is rate-wise per GSTIN — matches the GSTR-8 return shape. CSV is a flat summary.
        </p>
      </div>

      {/* GSTR-1 per-merchant panel */}
      <div className="rounded-lg border border-gray-200 bg-white p-4" data-testid="gstr1-panel">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-gray-900">GSTR-1 (outward supplies) per merchant:</span>
          <input
            type="number"
            min={1}
            placeholder="Merchant ID"
            value={gstr1MerchantId}
            onChange={e => setGstr1MerchantId(e.target.value)}
            className="w-32 rounded-md border-gray-300 text-sm focus:border-primary-500 focus:ring-primary-500"
            data-testid="gstr1-merchant-input"
          />
          <input
            type="month"
            value={gstr1Month}
            onChange={e => setGstr1Month(e.target.value)}
            className="rounded-md border-gray-300 text-sm focus:border-primary-500 focus:ring-primary-500"
            data-testid="gstr1-month-input"
          />
          <button
            onClick={() => {
              const id = parseInt(gstr1MerchantId, 10);
              if (!id) { toast.error('Enter a merchant ID'); return; }
              adminDownloadGstr1Json(id, gstr1Month).catch(e =>
                toast.error(e instanceof Error ? e.message : 'Download failed')
              );
            }}
            className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            data-testid="gstr1-download-btn"
          >
            <ArrowDownTrayIcon className="h-4 w-4" />
            Download JSON
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-2">
          Matches the GST portal's offline tool upload format. CA imports the file; zero transcription.
        </p>
      </div>

      {/* Alerts */}
      {alerts.length > 0 && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4" data-testid="alerts-panel">
          <div className="flex items-center gap-2 mb-2">
            <BellAlertIcon className="h-5 w-5 text-rose-600" />
            <h2 className="text-sm font-medium text-rose-900">
              {alerts.length} unresolved alert{alerts.length > 1 ? 's' : ''}
            </h2>
          </div>
          <ul className="space-y-2">
            {alerts.map(a => (
              <li key={a.alert_id} className="flex flex-wrap items-start justify-between gap-2 text-sm text-rose-900">
                <div className="flex-1">
                  <div className="font-medium">{a.subject}</div>
                  <div className="text-xs opacity-75">{a.message}</div>
                </div>
                <button
                  onClick={() => handleResolveAlert(a)}
                  className="rounded-md border border-rose-300 bg-white px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                >
                  Mark resolved
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Settlements table */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-gray-200">
          <h2 className="text-base font-medium text-gray-900">Settlements</h2>
          <div className="flex gap-2">
            {(['pending', 'released', 'held'] as SettlementStatus[]).map(s => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`rounded-md px-3 py-1 text-xs font-medium ${
                  statusFilter === s
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
                data-testid={`filter-${s}`}
              >
                {s}
              </button>
            ))}
            <button
              onClick={loadAll}
              className="rounded-md bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600 hover:bg-gray-200"
              title="Refresh"
            >
              <ArrowPathIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">Loading…</div>
        ) : !settlements.length ? (
          <div className="p-8 text-center text-sm text-gray-500">Nothing in this bucket.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left font-medium text-gray-500">ID</th>
                  <th className="px-4 py-2 text-left font-medium text-gray-500">Merchant</th>
                  <th className="px-4 py-2 text-left font-medium text-gray-500">Cycle</th>
                  <th className="px-4 py-2 text-right font-medium text-gray-500">Gross</th>
                  <th className="px-4 py-2 text-right font-medium text-gray-500">Net</th>
                  <th className="px-4 py-2 text-left font-medium text-gray-500">Status</th>
                  <th className="px-4 py-2 text-left font-medium text-gray-500">UTR</th>
                  <th className="px-4 py-2 text-right font-medium text-gray-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {settlements.map(s => (
                  <tr key={s.settlement_id} className="hover:bg-gray-50" data-testid={`admin-settlement-row-${s.settlement_id}`}>
                    <td className="px-4 py-2 font-mono text-xs">{s.settlement_id}</td>
                    <td className="px-4 py-2">{s.merchant_business_name || `#${s.merchant_id}`}</td>
                    <td className="px-4 py-2">{s.cycle_date}</td>
                    <td className="px-4 py-2 text-right">{formatRupees(s.gross_collected)}</td>
                    <td className="px-4 py-2 text-right font-medium">{formatRupees(s.net_payable)}</td>
                    <td className="px-4 py-2">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusPillClasses(s.status)}`}>
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-2 font-mono text-xs text-gray-700">{s.bank_reference || '—'}</td>
                    <td className="px-4 py-2 text-right">
                      <div className="inline-flex gap-1 flex-wrap justify-end">
                        {s.status === 'pending' && (
                          <>
                            <button
                              onClick={() => { setReleaseFor(s); setBankRef(''); }}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                              data-testid={`release-${s.settlement_id}`}
                            >
                              <CheckCircleIcon className="h-3.5 w-3.5" />
                              Release
                            </button>
                            <button
                              onClick={() => handleHold(s)}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                            >
                              <NoSymbolIcon className="h-3.5 w-3.5" />
                              Hold
                            </button>
                          </>
                        )}
                        {s.status === 'released' && (
                          <button
                            onClick={() => {
                              setAdjustFor(s);
                              setAdjAmount('');
                              setAdjReason('refund_clawback');
                              setAdjDescription('');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                            data-testid={`adjust-${s.settlement_id}`}
                            title="Create a signed adjustment to apply on this merchant's next cycle"
                          >
                            Adjust next cycle
                          </button>
                        )}
                        {s.status === 'held' && (
                          <button
                            onClick={() => handleUnhold(s)}
                            className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                          >
                            Un-hold
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Release modal */}
      {releaseFor && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => !releaseBusy && setReleaseFor(null)}
          data-testid="release-modal"
        >
          <div
            className="bg-white rounded-lg shadow-xl max-w-md w-full p-5"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-gray-900">
              Release settlement #{releaseFor.settlement_id}
            </h3>
            <p className="text-sm text-gray-600 mt-1">
              {releaseFor.merchant_business_name} · {formatRupees(releaseFor.net_payable)}
            </p>
            <label className="block mt-4 text-xs font-medium text-gray-700">
              NEFT UTR / bank reference
            </label>
            <input
              type="text"
              value={bankRef}
              onChange={e => setBankRef(e.target.value)}
              placeholder="e.g. HDFC123456789"
              className="mt-1 w-full rounded-md border-gray-300 text-sm focus:border-primary-500 focus:ring-primary-500"
              data-testid="release-utr-input"
              autoFocus
            />
            <p className="text-xs text-gray-500 mt-1">
              Marks this settlement as paid and stores the UTR on the record — merchant sees it on their payout statement.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setReleaseFor(null)}
                disabled={releaseBusy}
                className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                onClick={handleRelease}
                disabled={releaseBusy || !bankRef.trim()}
                className="rounded-md bg-primary-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-60"
                data-testid="release-confirm"
              >
                {releaseBusy ? 'Releasing…' : 'Confirm release'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Adjustment modal */}
      {adjustFor && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => !adjBusy && setAdjustFor(null)}
          data-testid="adjust-modal"
        >
          <div
            className="bg-white rounded-lg shadow-xl max-w-md w-full p-5"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-gray-900">
              Adjust next cycle for {adjustFor.merchant_business_name || `merchant #${adjustFor.merchant_id}`}
            </h3>
            <p className="text-sm text-gray-600 mt-1">
              The signed amount below folds into this merchant's next settlement.
              Use <strong>negative</strong> to claw back money (e.g. post-release refund).
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700">
                  Amount (signed, Rs)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={adjAmount}
                  onChange={e => setAdjAmount(e.target.value)}
                  placeholder="-100.00"
                  className="mt-1 w-full rounded-md border-gray-300 text-sm focus:border-primary-500 focus:ring-primary-500"
                  data-testid="adjust-amount-input"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700">
                  Reason
                </label>
                <select
                  value={adjReason}
                  onChange={e => setAdjReason(e.target.value)}
                  className="mt-1 w-full rounded-md border-gray-300 text-sm focus:border-primary-500 focus:ring-primary-500"
                  data-testid="adjust-reason-select"
                >
                  <option value="refund_clawback">Refund claw-back</option>
                  <option value="promo_credit">Promo credit</option>
                  <option value="commission_correction">Commission correction</option>
                  <option value="penalty">Penalty</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700">
                  Description (shown on audit trail)
                </label>
                <textarea
                  rows={3}
                  value={adjDescription}
                  onChange={e => setAdjDescription(e.target.value)}
                  placeholder="e.g. Buyer returned order ORD-ABC123 after Dec 10 settlement was released."
                  className="mt-1 w-full rounded-md border-gray-300 text-sm focus:border-primary-500 focus:ring-primary-500"
                  data-testid="adjust-description-input"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setAdjustFor(null)}
                disabled={adjBusy}
                className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateAdjustment}
                disabled={adjBusy || !adjAmount.trim() || !adjDescription.trim()}
                className="rounded-md bg-amber-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                data-testid="adjust-confirm"
              >
                {adjBusy ? 'Creating…' : 'Queue adjustment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


export default Settlements;
