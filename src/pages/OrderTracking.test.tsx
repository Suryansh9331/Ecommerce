/**
 * Component tests for the buyer order tracking page.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../services/fulfillmentApi', async () => {
  const actual = await vi.importActual<typeof import('../services/fulfillmentApi')>(
    '../services/fulfillmentApi'
  );
  return {
    ...actual,
    getOrderFulfillmentView: vi.fn(),
  };
});

import OrderTracking from './OrderTracking';
import * as api from '../services/fulfillmentApi';


function renderAt(orderId: string) {
  return render(
    <MemoryRouter initialEntries={[`/orders/${orderId}/tracking`]}>
      <Routes>
        <Route path="/orders/:orderId/tracking" element={<OrderTracking />} />
      </Routes>
    </MemoryRouter>
  );
}


beforeEach(() => {
  vi.clearAllMocks();
});


describe('OrderTracking page', () => {
  it('renders one merchant block for a single-merchant order', async () => {
    (api.getOrderFulfillmentView as ReturnType<typeof vi.fn>).mockResolvedValue({
      order_id: 'ORD-A',
      order_status: 'in_transit',
      is_multi_merchant: false,
      merchants: [
        {
          merchant_id: 1,
          business_name: 'Shop A',
          item_count: 2,
          items: [
            { order_item_id: 1, product_name: 'Widget', quantity: 2, line_total_inclusive_gst: '200.00' },
          ],
          lifecycle: {
            state: 'in_transit',
            carrier_name: 'Delhivery',
            awb_code: 'AWB123',
          },
        },
      ],
    });

    renderAt('ORD-A');
    await waitFor(() => {
      expect(screen.getByTestId('merchant-tracking-1')).toBeInTheDocument();
    });
    expect(screen.getByText('Shop A')).toBeInTheDocument();
    expect(screen.getByText('Delhivery')).toBeInTheDocument();
  });

  it('renders multiple merchant blocks for multi-merchant orders', async () => {
    (api.getOrderFulfillmentView as ReturnType<typeof vi.fn>).mockResolvedValue({
      order_id: 'ORD-B',
      order_status: 'processing',
      is_multi_merchant: true,
      merchants: [
        { merchant_id: 1, business_name: 'A', item_count: 1, items: [], lifecycle: { state: 'in_transit' } },
        { merchant_id: 2, business_name: 'B', item_count: 1, items: [], lifecycle: { state: 'accepted' } },
      ],
    });
    renderAt('ORD-B');
    await waitFor(() => {
      expect(screen.getByTestId('merchant-tracking-1')).toBeInTheDocument();
      expect(screen.getByTestId('merchant-tracking-2')).toBeInTheDocument();
    });
  });

  it('shows the terminal-negative message for a cancelled slice', async () => {
    (api.getOrderFulfillmentView as ReturnType<typeof vi.fn>).mockResolvedValue({
      order_id: 'ORD-C',
      order_status: 'cancelled_by_customer',
      is_multi_merchant: false,
      merchants: [
        { merchant_id: 1, business_name: 'A', item_count: 1, items: [], lifecycle: { state: 'cancelled' } },
      ],
    });
    renderAt('ORD-C');
    await waitFor(() => {
      expect(screen.getByText(/was cancelled/i)).toBeInTheDocument();
    });
  });

  it('shows the exception banner when lifecycle has an exception_reason', async () => {
    (api.getOrderFulfillmentView as ReturnType<typeof vi.fn>).mockResolvedValue({
      order_id: 'ORD-D',
      order_status: 'processing',
      is_multi_merchant: false,
      merchants: [
        {
          merchant_id: 1,
          business_name: 'A',
          item_count: 1,
          items: [],
          lifecycle: { state: 'exception', exception_reason: 'courier_pickup_failed: SR auth' },
        },
      ],
    });
    renderAt('ORD-D');
    await waitFor(() => {
      expect(screen.getByText(/courier_pickup_failed/)).toBeInTheDocument();
    });
  });

  it('falls back to a friendly error message on load failure', async () => {
    (api.getOrderFulfillmentView as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error('Not allowed')
    );
    renderAt('ORD-E');
    await waitFor(() => {
      expect(screen.getByText(/No tracking info available/i)).toBeInTheDocument();
    });
  });
});
