/**
 * Component tests for the merchant Returns page.
 *
 * Mocks the returnsApi module so we exercise rendering + bucket tab filtering
 * without touching the network. Focus is on:
 *   * each return lands in the right tab
 *   * action buttons map correctly to the order's status
 *   * reject modal gates on reason
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

vi.mock('../../services/returnsApi', async () => {
  const actual = await vi.importActual<typeof import('../../services/returnsApi')>(
    '../../services/returnsApi'
  );
  return {
    ...actual,
    listMyReturns: vi.fn(),
    approveReturn: vi.fn(),
    rejectReturn: vi.fn(),
    markReturnReceived: vi.fn(),
    completeReturn: vi.fn(),
  };
});

import Returns from './Returns';
import * as api from '../../services/returnsApi';


function mkReturn(overrides: Partial<api.ReturnOrder> = {}): api.ReturnOrder {
  return {
    order_id: 'ORD-A1',
    order_status: 'return_requested',
    order_date: '2026-12-01T00:00:00Z',
    total_amount: '500.00',
    currency: 'INR',
    items: [{
      order_item_id: 1,
      product_name_at_purchase: 'X',
      quantity: 1,
      line_item_total_inclusive_gst: '500.00',
    }],
    ...overrides,
  };
}


beforeEach(() => {
  vi.clearAllMocks();
});


describe('Returns page', () => {
  it('tabs show counts matching the bucket classifier', async () => {
    (api.listMyReturns as ReturnType<typeof vi.fn>).mockResolvedValue({
      returns: [
        mkReturn({ order_id: 'A', order_status: 'return_requested' }),
        mkReturn({ order_id: 'B', order_status: 'return_approved' }),
        mkReturn({ order_id: 'C', order_status: 'return_completed' }),
        mkReturn({ order_id: 'D', order_status: 'refund_processing' }),
      ],
      pagination: { page: 1, per_page: 50, total: 4, total_pages: 1 },
    });

    render(<Returns />);

    await waitFor(() => {
      const pending = screen.getByTestId('returns-tab-pending');
      const active = screen.getByTestId('returns-tab-active');
      const closed = screen.getByTestId('returns-tab-closed');
      expect(pending.textContent).toContain('1');
      expect(active.textContent).toContain('2'); // approved + refund_processing
      expect(closed.textContent).toContain('1');
    });
  });

  it('pending tab shows approve + reject buttons', async () => {
    (api.listMyReturns as ReturnType<typeof vi.fn>).mockResolvedValue({
      returns: [mkReturn({ order_id: 'A', order_status: 'return_requested' })],
      pagination: { page: 1, per_page: 50, total: 1, total_pages: 1 },
    });
    render(<Returns />);

    await waitFor(() => {
      // Mobile + desktop both render in jsdom (no media queries), so each
      // testid appears twice. Count matters less than existence.
      expect(screen.getAllByTestId('approve-A').length).toBeGreaterThan(0);
      expect(screen.getAllByTestId('reject-A').length).toBeGreaterThan(0);
    });
  });

  it('active tab shows receive button for return_approved rows', async () => {
    (api.listMyReturns as ReturnType<typeof vi.fn>).mockResolvedValue({
      returns: [mkReturn({ order_id: 'B', order_status: 'return_approved' })],
      pagination: { page: 1, per_page: 50, total: 1, total_pages: 1 },
    });
    render(<Returns />);

    await waitFor(() => {
      const tab = screen.getByTestId('returns-tab-active');
      fireEvent.click(tab);
    });
    const buttons = await screen.findAllByTestId('receive-B');
    expect(buttons.length).toBeGreaterThan(0);
  });

  it('reject modal requires a reason before submit', async () => {
    (api.listMyReturns as ReturnType<typeof vi.fn>).mockResolvedValue({
      returns: [mkReturn({ order_id: 'A', order_status: 'return_requested' })],
      pagination: { page: 1, per_page: 50, total: 1, total_pages: 1 },
    });
    render(<Returns />);
    await waitFor(() => {
      const rejectBtns = screen.getAllByTestId('reject-A');
      fireEvent.click(rejectBtns[0]);
    });

    const confirm = screen.getByTestId('reject-confirm') as HTMLButtonElement;
    expect(confirm.disabled).toBe(true); // no reason yet

    const input = screen.getByTestId('reject-reason-input') as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'outside return window' } });
    expect(confirm.disabled).toBe(false);
  });

  it('empty state when there are no returns at all', async () => {
    (api.listMyReturns as ReturnType<typeof vi.fn>).mockResolvedValue({
      returns: [],
      pagination: { page: 1, per_page: 50, total: 0, total_pages: 0 },
    });
    render(<Returns />);
    await waitFor(() => {
      expect(screen.getByText(/Nothing here/i)).toBeInTheDocument();
    });
  });
});
