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

  it('shows the saved payment term, rejects fractions, and submits an updated term', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    vi.spyOn(financeHooks, 'useInspectionFinanceSettings').mockReturnValue({
      data: { commissionRate: 25, depositRate: 30, paymentDueDays: 7, configured: true },
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof financeHooks.useInspectionFinanceSettings>);
    vi.spyOn(financeHooks, 'useUpdateInspectionFinanceSettings').mockReturnValue({
      mutateAsync,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof financeHooks.useUpdateInspectionFinanceSettings>);

    renderWithClient(<PlatformFinanceSettingsPage />);
    const term = screen.getByRole('spinbutton', { name: /payment term/i });
    expect((term as HTMLInputElement).value).toBe('7');
    fireEvent.change(term, { target: { value: '7.5' } });
    fireEvent.click(screen.getByRole('button', { name: /Save changes/i }));
    expect(screen.queryByRole('button', { name: /Confirm save/i })).toBeNull();
    expect(mutateAsync).not.toHaveBeenCalled();

    fireEvent.change(term, { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: /Save changes/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirm save/i }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({
      commissionRate: 25, depositRate: 30, paymentDueDays: 12,
    }));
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

    const depositInput = screen.getByRole('spinbutton', { name: /Contract Deposit Rate/i }) as HTMLInputElement;
    const commInput = screen.getByRole('spinbutton', { name: /Commission Rate/i }) as HTMLInputElement;

    expect(depositInput.value).toBe('30');
    expect(commInput.value).toBe('25');
    expect(screen.queryByLabelText(/VAT Rate/i)).toBeNull();
    expect(screen.queryByLabelText(/TNCN Rate/i)).toBeNull();
    expect(screen.queryByLabelText(/TNCN Withholding Threshold/i)).toBeNull();

    fireEvent.change(depositInput, { target: { value: '40' } });
    fireEvent.change(commInput, { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: /Save changes/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirm save/i }));

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        commissionRate: 20,
        depositRate: 40,
      });
    });
  });
});
