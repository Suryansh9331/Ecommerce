/**
 * Buyer-facing order tracking page — milestone timeline per merchant.
 *
 * URL: /orders/:orderId/tracking
 * One milestone pill-bar per merchant on the order. Multi-merchant orders
 * show one block per merchant; single-merchant orders show one block.
 *
 * Uses the per-merchant fulfillment read model from Sprint 5 so the data
 * reflects the ACTUAL shipment state, not the flattened order_status.
 */
import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  TruckIcon,
} from '@heroicons/react/24/outline';

import {
  MerchantBlock,
  OrderFulfillmentView,
  friendlyLifecycleLabel,
  getOrderFulfillmentView,
  milestonesForLifecycle,
} from '../services/fulfillmentApi';


const TERMINAL_NEGATIVE = new Set(['cancelled', 'returning']);


const OrderTracking: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const [view, setView] = useState<OrderFulfillmentView | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orderId) return;
    (async () => {
      try {
        const r = await getOrderFulfillmentView(orderId);
        setView(r);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Failed to load tracking');
      } finally {
        setLoading(false);
      }
    })();
  }, [orderId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-500">
        Loading tracking…
      </div>
    );
  }

  if (!view) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-500">
        No tracking info available.
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-6 px-4">
      <div className="max-w-3xl mx-auto space-y-4">
        <Link
          to="/orders"
          className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Back to orders
        </Link>

        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h1 className="text-lg sm:text-xl font-semibold text-gray-900 font-mono">
                {view.order_id}
              </h1>
              <p className="text-xs text-gray-500">
                {view.is_multi_merchant
                  ? `${view.merchants.length} merchants on this order — each ships separately`
                  : 'Order tracking'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
              Order status: {view.order_status.replace(/_/g, ' ')}
            </span>
          </div>
        </div>

        {view.merchants.map(block => (
          <MerchantTrackingCard key={block.merchant_id} block={block} />
        ))}
      </div>
    </div>
  );
};


const MerchantTrackingCard: React.FC<{ block: MerchantBlock }> = ({ block }) => {
  const state = block.lifecycle.state;
  const isTerminalNegative = TERMINAL_NEGATIVE.has(state);
  const milestones = milestonesForLifecycle(state);
  const label = friendlyLifecycleLabel(state);

  return (
    <div
      className="bg-white border border-gray-200 rounded-lg p-4 sm:p-5"
      data-testid={`merchant-tracking-${block.merchant_id}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-gray-900">
            {block.business_name || `Merchant #${block.merchant_id}`}
          </h2>
          <p className="text-xs text-gray-500">
            {block.item_count} item{block.item_count !== 1 ? 's' : ''}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
            state === 'delivered'
              ? 'bg-emerald-100 text-emerald-800'
              : isTerminalNegative
              ? 'bg-rose-100 text-rose-800'
              : state === 'exception'
              ? 'bg-rose-100 text-rose-800'
              : state === 'awaiting_accept'
              ? 'bg-gray-100 text-gray-700'
              : 'bg-amber-100 text-amber-800'
          }`}
          data-testid={`lifecycle-badge-${block.merchant_id}`}
        >
          {state === 'delivered' && <CheckCircleIcon className="h-3.5 w-3.5" />}
          {isTerminalNegative && <ExclamationTriangleIcon className="h-3.5 w-3.5" />}
          {state === 'in_transit' && <TruckIcon className="h-3.5 w-3.5" />}
          {state === 'awaiting_accept' && <ClockIcon className="h-3.5 w-3.5" />}
          {label}
        </span>
      </div>

      {isTerminalNegative ? (
        <p className="mt-3 text-sm text-gray-600">
          {state === 'cancelled'
            ? 'This part of your order was cancelled.'
            : 'Return is being processed. You will receive an update soon.'}
        </p>
      ) : (
        <div className="mt-4">
          <ol className="flex items-start gap-2 overflow-x-auto pb-2" data-testid={`milestones-${block.merchant_id}`}>
            {milestones.map((m, i) => (
              <li key={m.key} className="flex-1 min-w-[90px]">
                <div
                  className={`h-2 rounded-full ${
                    m.reached || m.current
                      ? m.current ? 'bg-amber-400' : 'bg-emerald-500'
                      : 'bg-gray-200'
                  }`}
                />
                <div
                  className={`mt-1 text-[11px] ${
                    m.current ? 'font-semibold text-amber-800'
                      : m.reached ? 'text-emerald-800'
                      : 'text-gray-500'
                  }`}
                  data-step={m.key}
                >
                  {m.label}
                </div>
                {i === milestones.length - 1 ? null : null}
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Carrier info */}
      {(block.lifecycle.carrier_name || block.lifecycle.awb_code) && (
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-gray-600" data-testid={`carrier-${block.merchant_id}`}>
          {block.lifecycle.carrier_name && (
            <div>
              <div className="uppercase text-[10px] tracking-wider text-gray-400">Carrier</div>
              <div className="font-medium text-gray-900">{block.lifecycle.carrier_name}</div>
            </div>
          )}
          {block.lifecycle.awb_code && (
            <div>
              <div className="uppercase text-[10px] tracking-wider text-gray-400">AWB</div>
              <div className="font-mono text-gray-900">{block.lifecycle.awb_code}</div>
            </div>
          )}
          {block.lifecycle.actual_delivery_date && (
            <div>
              <div className="uppercase text-[10px] tracking-wider text-gray-400">Delivered on</div>
              <div className="font-medium text-gray-900">
                {new Date(block.lifecycle.actual_delivery_date).toLocaleDateString()}
              </div>
            </div>
          )}
          {block.lifecycle.last_synced_at && (
            <div>
              <div className="uppercase text-[10px] tracking-wider text-gray-400">Last update</div>
              <div className="text-gray-900">
                {new Date(block.lifecycle.last_synced_at).toLocaleString()}
              </div>
            </div>
          )}
        </div>
      )}

      {block.lifecycle.exception_reason && (
        <div className="mt-3 rounded-md bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
          <strong>Exception:</strong> {block.lifecycle.exception_reason}
        </div>
      )}

      {/* Items */}
      <details className="mt-4">
        <summary className="text-xs font-medium text-gray-600 cursor-pointer">
          Items from this seller ({block.item_count})
        </summary>
        <ul className="mt-2 space-y-1 text-sm text-gray-700">
          {block.items.map(i => (
            <li key={i.order_item_id} className="flex justify-between">
              <span className="truncate">{i.product_name} × {i.quantity}</span>
              <span className="text-gray-500">Rs {parseFloat(i.line_total_inclusive_gst).toFixed(2)}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
};


export default OrderTracking;
