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

  it('renders commission and deposit fields and allows submitting updated rates', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    vi.spyOn(financeHooks, 'useInspectionFinanceSettings').mockReturnValue({
      data: {
        commissionRate: 25.0,
        depositRate: 30.0,
        configured: true,
        updatedByUserId: 'admin-1',
        updatedAt: '2026-10-30T10:00:00Z',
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

    expect(depositInput.value).toBe('30');
    expect(commInput.value).toBe('25');
    expect(screen.queryByLabelText(/VAT Rate/i)).toBeNull();
    expect(screen.queryByLabelText(/TNCN Rate/i)).toBeNull();
    expect(screen.queryByLabelText(/TNCN Withholding Threshold/i)).toBeNull();

    fireEvent.change(depositInput, { target: { value: '40' } });
    fireEvent.change(commInput, { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Rates/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirm save/i }));

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        commissionRate: 20,
        depositRate: 40,
      });
    });
  });
});
