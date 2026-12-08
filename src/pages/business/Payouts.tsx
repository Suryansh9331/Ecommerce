/**
 * Merchant payouts page — "when do I get paid, how much, and why".
 *
 * Shows two things:
 *   1. Next cycle preview — what WILL pay out when tonight's cron runs.
 *   2. History — every past Settlement with status + net paid + PDF.
 *
 * The preview card is the primary trust-builder: merchants complain most
 * when numbers appear out of nowhere. Showing the math per order before
 * money moves closes that gap.
 */
import React, { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  ArrowDownTrayIcon,
  ClockIcon,
  DocumentCheckIcon,
} from '@heroicons/react/24/outline';

import {
  Settlement,
  SettlementPreview,
  SettlementStatus,
  downloadMySettlementPdf,
  formatRupees,
  listMySettlements,
  previewMyNextCycle,
  statusPillClasses,
} from '../../services/settlementApi';


const Payouts: React.FC = () => {
  const [preview, setPreview] = useState<SettlementPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<SettlementStatus | 'all'>('all');
  const [downloading, setDownloading] = useState<Record<number, boolean>>({});

  const loadAll = async () => {
    setLoading(true);
    const [pv, list] = await Promise.allSettled([
      previewMyNextCycle(),
      listMySettlements({
        per_page: 50,
        status: statusFilter === 'all' ? undefined : statusFilter,
      }),
    ]);
    if (pv.status === 'fulfilled') {
      setPreview(pv.value);
      setPreviewError(null);
    } else {
      setPreview(null);
      setPreviewError(pv.reason instanceof Error ? pv.reason.message : 'Preview unavailable');
    }
    if (list.status === 'fulfilled') {
      setSettlements(list.value.settlements);
    } else {
      toast.error(list.reason instanceof Error ? list.reason.message : 'Failed to load settlements');
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleDownload = async (settlementId: number) => {
    setDownloading(prev => ({ ...prev, [settlementId]: true }));
    try {
      await downloadMySettlementPdf(settlementId);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Download failed');
    } finally {
      setDownloading(prev => ({ ...prev, [settlementId]: false }));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">Payouts</h1>
          <p className="text-sm text-gray-500">
            T+7 for prepaid orders · T+10 for COD · auto-generated nightly at 02:00 IST
          </p>
        </div>
      </div>

      {/* Next cycle preview */}
      <div
        className="rounded-lg border border-primary-200 bg-primary-50 p-4 sm:p-6"
        data-testid="next-cycle-preview"
      >
        <div className="flex items-start gap-3">
          <ClockIcon className="h-6 w-6 text-primary-600 shrink-0" />
          <div className="flex-1 min-w-0">
            <h2 className="text-base sm:text-lg font-medium text-primary-900">
              Next cycle preview
            </h2>
            {previewError && (
              <p className="text-sm text-rose-700 mt-1">{previewError}</p>
            )}
            {!previewError && !preview && (
              <p className="text-sm text-primary-700 mt-1">
                {loading ? 'Loading…' : 'Nothing eligible yet. Keep delivering orders.'}
              </p>
            )}
            {preview && (
              <>
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                  <PreviewMetric label="Orders" value={String(preview.order_count)} />
                  <PreviewMetric label="Gross" value={formatRupees(preview.gross_collected)} />
                  <PreviewMetric label="Deductions" value={formatRupees(
                    parseFloat(preview.commission) +
                    parseFloat(preview.gst_on_fee) +
                    parseFloat(preview.tcs) +
                    parseFloat(preview.tds)
                  )} />
                  <PreviewMetric
                    label="Est. net"
                    value={formatRupees(preview.estimated_net_payable)}
                    emphasis
                  />
                </div>
                {parseFloat(preview.carry_forward_prev) !== 0 && (
                  <p className="text-xs text-primary-800 mt-2">
                    Includes carry-forward of {formatRupees(preview.carry_forward_prev)} from previous cycle.
                  </p>
                )}
                {preview.orders.length > 0 && (
                  <details className="mt-3">
                    <summary className="text-xs font-medium text-primary-700 cursor-pointer">
                      Order breakdown ({preview.orders.length})
                    </summary>
                    <div className="mt-2 overflow-x-auto">
                      <table className="min-w-full text-xs">
                        <thead className="bg-white">
                          <tr>
                            <th className="text-left px-2 py-1">Order</th>
                            <th className="text-left px-2 py-1">Delivered</th>
                            <th className="text-right px-2 py-1">Gross</th>
                            <th className="text-right px-2 py-1">Net</th>
                          </tr>
                        </thead>
                        <tbody>
                          {preview.orders.map(o => (
                            <tr key={o.order_id} className="odd:bg-white/60">
                              <td className="px-2 py-1 font-mono">{o.order_id}</td>
                              <td className="px-2 py-1">{new Date(o.delivered_at).toLocaleDateString()}</td>
                              <td className="px-2 py-1 text-right">{formatRupees(o.gross)}</td>
                              <td className="px-2 py-1 text-right font-medium">{formatRupees(o.net)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* History table */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <DocumentCheckIcon className="h-5 w-5 text-gray-500" />
            <h2 className="text-base font-medium text-gray-900">Settlement history</h2>
          </div>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as SettlementStatus | 'all')}
            className="rounded-md border-gray-300 text-sm focus:border-primary-500 focus:ring-primary-500"
            data-testid="status-filter"
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="released">Released</option>
            <option value="held">On hold</option>
          </select>
        </div>

        {loading && !settlements.length ? (
          <div className="p-8 text-center text-sm text-gray-500">Loading…</div>
        ) : !settlements.length ? (
          <div className="p-8 text-center text-sm text-gray-500">
            No settlements yet. Your first payout appears here after your first order crosses the window.
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="block lg:hidden divide-y divide-gray-200">
              {settlements.map(s => (
                <SettlementCard
                  key={s.settlement_id}
                  settlement={s}
                  busy={!!downloading[s.settlement_id]}
                  onDownload={handleDownload}
                />
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">Cycle</th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">Orders</th>
                    <th className="px-4 py-2 text-right font-medium text-gray-500">Gross</th>
                    <th className="px-4 py-2 text-right font-medium text-gray-500">Net</th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">Status</th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">UTR</th>
                    <th className="px-4 py-2 text-right font-medium text-gray-500">Statement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {settlements.map(s => (
                    <tr key={s.settlement_id} className="hover:bg-gray-50" data-testid={`settlement-row-${s.settlement_id}`}>
                      <td className="px-4 py-2">{s.cycle_date}</td>
                      <td className="px-4 py-2">{s.order_count}</td>
                      <td className="px-4 py-2 text-right">{formatRupees(s.gross_collected)}</td>
                      <td className="px-4 py-2 text-right font-medium">{formatRupees(s.net_payable)}</td>
                      <td className="px-4 py-2">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusPillClasses(s.status)}`}>
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-2 font-mono text-xs text-gray-700">
                        {s.bank_reference || '—'}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <button
                          onClick={() => handleDownload(s.settlement_id)}
                          disabled={!!downloading[s.settlement_id]}
                          className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                          data-testid={`pdf-${s.settlement_id}`}
                        >
                          <ArrowDownTrayIcon className="h-3.5 w-3.5" />
                          PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};


const PreviewMetric: React.FC<{ label: string; value: string; emphasis?: boolean }> = ({
  label, value, emphasis,
}) => (
  <div className="bg-white/60 rounded px-3 py-2">
    <div className="text-[11px] uppercase tracking-wide text-primary-700">{label}</div>
    <div className={emphasis ? 'text-lg font-semibold text-primary-900' : 'text-sm font-medium text-primary-900'}>
      {value}
    </div>
  </div>
);


const SettlementCard: React.FC<{
  settlement: Settlement;
  busy: boolean;
  onDownload: (id: number) => void;
}> = ({ settlement: s, busy, onDownload }) => (
  <div className="p-4 space-y-2" data-testid={`settlement-card-${s.settlement_id}`}>
    <div className="flex justify-between items-start">
      <div>
        <div className="text-sm font-medium text-gray-900">Cycle {s.cycle_date}</div>
        <div className="text-xs text-gray-500">{s.order_count} orders</div>
      </div>
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusPillClasses(s.status)}`}>
        {s.status}
      </span>
    </div>
    <div className="flex justify-between text-sm">
      <span className="text-gray-500">Gross</span>
      <span>{formatRupees(s.gross_collected)}</span>
    </div>
    <div className="flex justify-between text-sm">
      <span className="text-gray-500">Net paid</span>
      <span className="font-medium">{formatRupees(s.net_payable)}</span>
    </div>
    {s.bank_reference && (
      <div className="flex justify-between text-xs text-gray-600">
        <span>UTR</span>
        <span className="font-mono">{s.bank_reference}</span>
      </div>
    )}
    <button
      onClick={() => onDownload(s.settlement_id)}
      disabled={busy}
      className="mt-2 w-full inline-flex items-center justify-center gap-1 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
    >
      <ArrowDownTrayIcon className="h-3.5 w-3.5" />
      Statement PDF
    </button>
  </div>
);


export default Payouts;
