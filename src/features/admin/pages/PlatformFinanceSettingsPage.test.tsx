import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PlatformFinanceSettingsPage from './PlatformFinanceSettingsPage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as financeHooks from '../hooks/useInspectionFinance';

vi.mock('../hooks/useInspectionFinance');

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe('PlatformFinanceSettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders settings fields and allows submitting updated rates', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    vi.spyOn(financeHooks, 'useInspectionFinanceSettings').mockReturnValue({
      data: {
        commissionRate: 25.0,
        vatRate: 10.0,
        tncnRate: 10.0,
        tncnThresholdAmount: 2000000,
        depositRate: 30.0,
        configured: true,
        updatedByUserId: 'admin-1',
        updatedAt: '2026-10-30T10:00:00Z',
        accountingDisclaimer: 'Test disclaimer',
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    } as any);

    vi.spyOn(financeHooks, 'useUpdateInspectionFinanceSettings').mockReturnValue({
      mutateAsync,
      isPending: false,
      isError: false,
      error: null,
    } as any);

    renderWithClient(<PlatformFinanceSettingsPage />);

    const depositInput = screen.getByLabelText(/Contract Deposit Rate/i) as HTMLInputElement;
    const commInput = screen.getByLabelText(/Commission Rate/i) as HTMLInputElement;
    const vatInput = screen.getByLabelText(/VAT Rate/i) as HTMLInputElement;
    const tncnInput = screen.getByLabelText(/TNCN Rate/i) as HTMLInputElement;
    const thresholdInput = screen.getByLabelText(/TNCN Withholding Threshold/i) as HTMLInputElement;

    expect(depositInput.value).toBe('30');
    expect(commInput.value).toBe('25');
    expect(vatInput.value).toBe('10');
    expect(tncnInput.value).toBe('10');
    expect(thresholdInput.value).toBe('2000000');

    fireEvent.change(depositInput, { target: { value: '40' } });
    fireEvent.change(commInput, { target: { value: '20' } });
    fireEvent.change(thresholdInput, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Rates/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirm save/i }));

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        commissionRate: 20,
        vatRate: 10,
        tncnRate: 10,
        tncnThresholdAmount: 0,
        depositRate: 40,
      });
    });
  });
});
