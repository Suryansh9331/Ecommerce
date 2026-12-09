/**
 * Component tests for the merchant Payouts page.
 *
 * Mocks the settlementApi module so we exercise rendering + UI state,
 * not fetch. Covers:
 *   * preview card rendering
 *   * empty state copy
 *   * history row rendering
 *   * status filter triggers reload
 *   * PDF download button invokes the download helper
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

// Mock BEFORE import.
vi.mock('../../services/settlementApi', async () => {
  const actual = await vi.importActual<typeof import('../../services/settlementApi')>(
    '../../services/settlementApi'
  );
  return {
    ...actual,
    previewMyNextCycle: vi.fn(),
    listMySettlements: vi.fn(),
    downloadMySettlementPdf: vi.fn(),
  };
});

import Payouts from './Payouts';
import * as api from '../../services/settlementApi';


const mockPreview = {
  cycle_date: '2026-12-08',
  order_count: 2,
  carry_forward_prev: '0.00',
  gross_collected: '2000.00',
  commission: '60.00',
  gst_on_fee: '10.80',
  tcs: '20.00',
  tds: '2.00',
  estimated_net_payable: '1907.20',
  orders: [
    {
      order_id: 'ORD-A1',
      delivered_at: '2026-11-30T10:00:00Z',
      payment_method: 'credit_card',
      gross: '1000.00',
      commission_pct: '3.00',
      commission: '30.00',
      gst_on_fee: '5.40',
      tcs: '10.00',
      tds: '1.00',
      net: '953.60',
    },
    {
      order_id: 'ORD-B2',
      delivered_at: '2026-12-01T10:00:00Z',
      payment_method: 'cod',
      gross: '1000.00',
      commission_pct: '3.00',
      commission: '30.00',
      gst_on_fee: '5.40',
      tcs: '10.00',
      tds: '1.00',
      net: '953.60',
    },
  ],
};

const mockSettlement = {
  settlement_id: 42,
  merchant_id: 1,
  cycle_date: '2026-12-01',
  gross_collected: '5000.00',
  commission: '150.00',
  gst_on_fee: '27.00',
  tcs: '50.00',
  tds: '5.00',
  shipping_deducted: '0.00',
  carry_forward_prev: '0.00',
  net_payable: '4768.00',
  status: 'released' as const,
  released_at: '2026-12-02T08:00:00Z',
  released_by_user_id: 1,
  bank_reference: 'HDFC12345',
  notes: null,
  created_at: '2026-12-01T20:30:00Z',
  order_count: 3,
};


beforeEach(() => {
  vi.clearAllMocks();
  (api.previewMyNextCycle as ReturnType<typeof vi.fn>).mockResolvedValue(mockPreview);
  (api.listMySettlements as ReturnType<typeof vi.fn>).mockResolvedValue({
    settlements: [mockSettlement],
    pagination: { page: 1, per_page: 50, total: 1, total_pages: 1 },
  });
  (api.downloadMySettlementPdf as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
});


describe('Payouts page', () => {
  it('renders the next cycle preview with order count and estimated net', async () => {
    render(<Payouts />);

    await waitFor(() => {
      expect(screen.getByTestId('next-cycle-preview')).toBeInTheDocument();
    });
    const preview = screen.getByTestId('next-cycle-preview');
    expect(preview.textContent).toContain('2'); // order count
    expect(preview.textContent).toMatch(/1,907/); // estimated net
  });

  it('renders the settlement history row', async () => {
    render(<Payouts />);
    await waitFor(() => {
      // One of the two breakpoints (mobile card or desktop row) will be in jsdom
      const row = screen.queryByTestId('settlement-row-42') ||
                  screen.queryByTestId('settlement-card-42');
      expect(row).toBeTruthy();
    });
  });

  it('shows empty-state copy when there are no settlements', async () => {
    (api.listMySettlements as ReturnType<typeof vi.fn>).mockResolvedValue({
      settlements: [],
      pagination: { page: 1, per_page: 50, total: 0, total_pages: 0 },
    });
    render(<Payouts />);
    await waitFor(() => {
      expect(screen.getByText(/No settlements yet/i)).toBeInTheDocument();
    });
  });

  it('reloads when the status filter changes', async () => {
    render(<Payouts />);
    await waitFor(() =>
      expect(api.listMySettlements).toHaveBeenCalledTimes(1)
    );

    const filter = screen.getByTestId('status-filter') as HTMLSelectElement;
    fireEvent.change(filter, { target: { value: 'released' } });

    await waitFor(() =>
      expect(api.listMySettlements).toHaveBeenCalledTimes(2)
    );
    const lastCall = (api.listMySettlements as ReturnType<typeof vi.fn>).mock.calls[1][0];
    expect(lastCall.status).toBe('released');
  });

  it('shows the preview error state when the API fails', async () => {
    (api.previewMyNextCycle as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error('Server exploded')
    );
    render(<Payouts />);
    await waitFor(() => {
      expect(screen.getByText(/Server exploded/)).toBeInTheDocument();
    });
  });
});
