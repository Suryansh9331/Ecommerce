/**
 * Merchant returns inbox.
 *
 * Three tabs:
 *   * Pending — new return requests needing merchant approval/rejection
 *   * Active  — approved returns in transit back, or refund being processed
 *   * Closed  — completed, rejected, or refunded
 *
 * Primary actions on each row depend on the order's current status. The
 * state machine lives server-side; this UI just picks the right button.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  ArchiveBoxIcon,
  CheckCircleIcon,
  ClockIcon,
  InboxArrowDownIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';

import {
  ReturnOrder,
  approveReturn,
  completeReturn,
  listMyReturns,
  markReturnReceived,
  rejectReturn,
  returnBucketForStatus,
} from '../../services/returnsApi';


type Tab = 'pending' | 'active' | 'closed';

const TABS: { key: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'pending', label: 'Pending', icon: ClockIcon },
  { key: 'active',  label: 'Active',  icon: InboxArrowDownIcon },
  { key: 'closed',  label: 'Closed',  icon: ArchiveBoxIcon },
];


function formatRupees(v: string): string {
  const n = parseFloat(v);
  if (Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n);
}


const Returns: React.FC = () => {
  const [all, setAll] = useState<ReturnOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('pending');
  const [rowBusy, setRowBusy] = useState<Record<string, string | null>>({});

  // Reject modal
  const [rejectFor, setRejectFor] = useState<ReturnOrder | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectBusy, setRejectBusy] = useState(false);

  // Complete modal
  const [completeFor, setCompleteFor] = useState<ReturnOrder | null>(null);
  const [refundInitiated, setRefundInitiated] = useState(true);
  const [completeBusy, setCompleteBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await listMyReturns(1, 100);
      setAll(r.returns);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load returns');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const buckets = useMemo(() => {
    const out: Record<Tab, ReturnOrder[]> = { pending: [], active: [], closed: [] };
    for (const r of all) {
      const b = returnBucketForStatus(r.order_status);
      if (b) out[b].push(r);
    }
    return out;
  }, [all]);

  const visible = buckets[tab];

  const setBusy = (id: string, label: string | null) =>
    setRowBusy(prev => ({ ...prev, [id]: label }));

  const handleApprove = async (o: ReturnOrder) => {
    setBusy(o.order_id, 'approving');
    try {
      const r = await approveReturn(o.order_id);
      if (r.reverse_pickup && 'success' in r.reverse_pickup && !r.reverse_pickup.success) {
        toast.error('Approved — reverse pickup failed, retry from order detail');
      } else {
        toast.success('Return approved — reverse pickup requested');
      }
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Approve failed');
    } finally {
      setBusy(o.order_id, null);
    }
  };

  const handleReceive = async (o: ReturnOrder) => {
    setBusy(o.order_id, 'receiving');
    try {
      await markReturnReceived(o.order_id);
      toast.success('Marked received at warehouse');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(o.order_id, null);
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectFor) return;
    if (!rejectReason.trim()) {
      toast.error('Rejection reason is required');
      return;
    }
    setRejectBusy(true);
    try {
      await rejectReturn(rejectFor.order_id, rejectReason.trim());
      toast.success('Return rejected');
      setRejectFor(null);
      setRejectReason('');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Reject failed');
    } finally {
      setRejectBusy(false);
    }
  };

  const handleCompleteConfirm = async () => {
    if (!completeFor) return;
    setCompleteBusy(true);
    try {
      await completeReturn(completeFor.order_id, refundInitiated);
      toast.success(refundInitiated ? 'Return closed — refund queued' : 'Return closed');
      setCompleteFor(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Complete failed');
    } finally {
      setCompleteBusy(false);
    }
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">Returns</h1>
        <p className="text-sm text-gray-500">Approve, reject, receive and close out buyer returns</p>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 overflow-x-auto" role="tablist" data-testid="returns-tabs">
        <nav className="flex min-w-max gap-2 sm:gap-6">
          {TABS.map(t => {
            const Icon = t.icon;
            const count = buckets[t.key].length;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={active}
                data-testid={`returns-tab-${t.key}`}
                onClick={() => setTab(t.key)}
                className={`px-2 sm:px-3 py-3 text-sm font-medium whitespace-nowrap border-b-2 inline-flex items-center gap-1 transition-colors ${
                  active
                    ? 'border-primary-500 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
                <span
                  className={`ml-1 inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-medium ${
                    active ? 'bg-primary-100 text-primary-700' : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Table / cards */}
      {loading ? (
        <div className="p-10 text-center text-sm text-gray-500">Loading…</div>
      ) : !visible.length ? (
        <div className="p-10 text-center text-sm text-gray-500 border border-gray-200 bg-white rounded-lg">
          Nothing here.
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          {/* Desktop */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left font-medium text-gray-500">Order</th>
                  <th className="px-4 py-2 text-left font-medium text-gray-500">Date</th>
                  <th className="px-4 py-2 text-left font-medium text-gray-500">Items</th>
                  <th className="px-4 py-2 text-right font-medium text-gray-500">Value</th>
                  <th className="px-4 py-2 text-left font-medium text-gray-500">Status</th>
                  <th className="px-4 py-2 text-right font-medium text-gray-500">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {visible.map(o => (
                  <tr key={o.order_id} data-testid={`return-row-${o.order_id}`}>
                    <td className="px-4 py-2 font-mono text-xs">{o.order_id}</td>
                    <td className="px-4 py-2">{new Date(o.order_date).toLocaleDateString()}</td>
                    <td className="px-4 py-2">{o.items.length}</td>
                    <td className="px-4 py-2 text-right">{formatRupees(o.total_amount)}</td>
                    <td className="px-4 py-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                        {o.order_status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <ActionButtons
                        order={o}
                        busy={rowBusy[o.order_id] || null}
                        onApprove={() => handleApprove(o)}
                        onReject={() => { setRejectFor(o); setRejectReason(''); }}
                        onReceive={() => handleReceive(o)}
                        onComplete={() => { setCompleteFor(o); setRefundInitiated(true); }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="block lg:hidden divide-y divide-gray-200">
            {visible.map(o => (
              <div key={o.order_id} className="p-4 space-y-2">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-sm font-medium text-gray-900 font-mono">{o.order_id}</div>
                    <div className="text-xs text-gray-500">
                      {new Date(o.order_date).toLocaleDateString()} · {o.items.length} item(s)
                    </div>
                  </div>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                    {o.order_status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="text-sm text-right font-medium">{formatRupees(o.total_amount)}</div>
                <ActionButtons
                  order={o}
                  busy={rowBusy[o.order_id] || null}
                  onApprove={() => handleApprove(o)}
                  onReject={() => { setRejectFor(o); setRejectReason(''); }}
                  onReceive={() => handleReceive(o)}
                  onComplete={() => { setCompleteFor(o); setRefundInitiated(true); }}
                  stacked
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reject modal */}
      {rejectFor && (
        <ModalShell title={`Reject return — ${rejectFor.order_id}`} onClose={() => !rejectBusy && setRejectFor(null)}>
          <label className="block text-xs font-medium text-gray-700 mt-2">
            Reason for rejection (shown to buyer)
          </label>
          <textarea
            value={rejectReason}
            onChange={e => setRejectReason(e.target.value)}
            rows={3}
            placeholder="e.g. Item shows signs of use; outside the return window per our policy."
            className="mt-1 w-full rounded-md border-gray-300 text-sm focus:border-primary-500 focus:ring-primary-500"
            data-testid="reject-reason-input"
            autoFocus
          />
          <div className="mt-4 flex justify-end gap-2">
            <button onClick={() => setRejectFor(null)} disabled={rejectBusy} className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60">
              Cancel
            </button>
            <button
              onClick={handleRejectConfirm}
              disabled={rejectBusy || !rejectReason.trim()}
              className="rounded-md bg-rose-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
              data-testid="reject-confirm"
            >
              {rejectBusy ? 'Rejecting…' : 'Confirm reject'}
            </button>
          </div>
        </ModalShell>
      )}

      {/* Complete modal */}
      {completeFor && (
        <ModalShell title={`Close return — ${completeFor.order_id}`} onClose={() => !completeBusy && setCompleteFor(null)}>
          <div className="mt-2 text-sm text-gray-700">
            Choose how this return closes out.
          </div>
          <div className="mt-3 space-y-2 text-sm">
            <label className="flex items-start gap-2">
              <input
                type="radio"
                checked={refundInitiated}
                onChange={() => setRefundInitiated(true)}
                className="mt-1"
                data-testid="refund-yes-radio"
              />
              <span>
                <strong>Queue refund</strong> — order moves to <em>REFUND_PROCESSING</em>.
                Admin runs the Razorpay refund manually and marks it refunded.
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="radio"
                checked={!refundInitiated}
                onChange={() => setRefundInitiated(false)}
                className="mt-1"
              />
              <span>
                <strong>No refund</strong> — replacement already shipped, or buyer agreed to credit.
                Order moves to <em>RETURN_COMPLETED</em>.
              </span>
            </label>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button onClick={() => setCompleteFor(null)} disabled={completeBusy} className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60">
              Cancel
            </button>
            <button
              onClick={handleCompleteConfirm}
              disabled={completeBusy}
              className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
              data-testid="complete-confirm"
            >
              {completeBusy ? 'Closing…' : 'Confirm close'}
            </button>
          </div>
        </ModalShell>
      )}
    </div>
  );
};


interface ActionButtonsProps {
  order: ReturnOrder;
  busy: string | null;
  onApprove: () => void;
  onReject: () => void;
  onReceive: () => void;
  onComplete: () => void;
  stacked?: boolean;
}

const ActionButtons: React.FC<ActionButtonsProps> = ({
  order, busy, onApprove, onReject, onReceive, onComplete, stacked,
}) => {
  const s = order.order_status.toLowerCase();
  const buttons: React.ReactNode[] = [];

  if (s === 'return_requested') {
    buttons.push(
      <button
        key="approve"
        onClick={onApprove}
        disabled={!!busy}
        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
        data-testid={`approve-${order.order_id}`}
      >
        <CheckCircleIcon className="h-3.5 w-3.5" />
        {busy === 'approving' ? '…' : 'Approve'}
      </button>
    );
    buttons.push(
      <button
        key="reject"
        onClick={onReject}
        disabled={!!busy}
        className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"
        data-testid={`reject-${order.order_id}`}
      >
        <XCircleIcon className="h-3.5 w-3.5" />
        Reject
      </button>
    );
  } else if (s === 'return_approved') {
    buttons.push(
      <button
        key="receive"
        onClick={onReceive}
        disabled={!!busy}
        className="inline-flex items-center gap-1 rounded-md bg-primary-600 px-2 py-1 text-xs font-medium text-white hover:bg-primary-700 disabled:opacity-60"
        data-testid={`receive-${order.order_id}`}
      >
        <InboxArrowDownIcon className="h-3.5 w-3.5" />
        {busy === 'receiving' ? '…' : 'Mark received'}
      </button>
    );
  } else if (s === 'return_received') {
    buttons.push(
      <button
        key="complete"
        onClick={onComplete}
        disabled={!!busy}
        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
        data-testid={`complete-${order.order_id}`}
      >
        <CheckCircleIcon className="h-3.5 w-3.5" />
        Close return
      </button>
    );
  }

  if (!buttons.length) {
    return <span className="text-xs text-gray-400">No action</span>;
  }

  return (
    <div className={stacked ? 'flex flex-wrap gap-2' : 'inline-flex gap-2 flex-wrap justify-end'}>
      {buttons}
    </div>
  );
};


const ModalShell: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, onClose, children }) => (
  <div
    className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
    onClick={onClose}
  >
    <div
      className="bg-white rounded-lg shadow-xl max-w-md w-full p-5"
      onClick={e => e.stopPropagation()}
    >
      <h3 className="text-base font-semibold text-gray-900">{title}</h3>
      {children}
    </div>
  </div>
);


export default Returns;
