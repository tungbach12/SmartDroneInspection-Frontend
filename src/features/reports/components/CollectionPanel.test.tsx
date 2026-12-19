import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { describe, it, vi, expect, afterEach } from 'vitest';
import { contractApi, type CollectionDetails } from '@/features/contracts/api/contractApi';
import { LocaleProvider, LOCALE_STORAGE_KEY } from '@/shared/i18n/LocaleProvider';
import { CollectionPanel } from './CollectionPanel';

function panel(overrides: Partial<CollectionDetails> = {}, canEdit = true, paid = false, inspectorPaid = false) {
  const details: CollectionDetails = {
    daysOverdue: 15, manualReconciliation: false, advanceStatus: 'READY', history: [], orderCode: null, ...overrides,
  };
  localStorage.setItem(LOCALE_STORAGE_KEY, 'vi');
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <LocaleProvider>
        <CollectionPanel requestId="r" occurrenceId="o" details={details} canEdit={canEdit}
          paid={paid} inspectorPaid={inspectorPaid} />
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

describe('Collection reminders', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.removeItem(LOCALE_STORAGE_KEY);
  });

  it('shows a pending transfer code without suggesting a new advance', () => {
    panel({ daysOverdue: 3, advanceStatus: 'PENDING', orderCode: 'SDIPAY991' });
    expect(screen.getByText('SDIPAY991')).toBeTruthy();
    expect(screen.getByText(/Kiểm tra sao kê/)).toBeTruthy();
    expect(screen.queryByText('Chưa ứng tiền cho Inspector')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('saves the follow-up details for the assigned manager at day 15', async () => {
    const save = vi.spyOn(contractApi, 'saveCollectionPlan').mockResolvedValue({
      daysOverdue: 15, advanceStatus: 'READY', manualReconciliation: false, orderCode: null, history: [],
    });
    panel();
    expect(screen.getByText('Chưa ứng tiền cho Inspector')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Phương án xử lý công nợ/), { target: { value: 'Gọi khách' } });
    fireEvent.change(screen.getByLabelText(/Người theo dõi/), { target: { value: 'Mai' } });
    fireEvent.change(screen.getByLabelText(/Ngày kiểm tra tiếp theo/), { target: { value: '2099-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phương án xử lý' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('r', 'o', { plan: 'Gọi khách', owner: 'Mai', nextReview: '2099-01-01' }));
  });

  it('keeps admin oversight read-only and hides advance reminders', () => {
    panel({ daysOverdue: 30, manualReconciliation: true }, false);
    expect(screen.getByText(/Công nợ kéo dài/)).toBeTruthy();
    expect(screen.queryByText('Chưa ứng tiền cho Inspector')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('keeps debt visible after an advance and retains history after payment', () => {
    const { unmount } = panel({ daysOverdue: 7 }, true, false, true);
    expect(screen.getByText('Đã quá hạn 7 ngày')).toBeTruthy();
    expect(screen.queryByText('Chưa ứng tiền cho Inspector')).toBeNull();
    unmount();
    panel({ history: [{ at: '2026-12-20T10:00:00Z', plan: 'Đã gọi', owner: 'Mai', nextReview: '2026-12-21', manual: false }] }, true, true);
    expect(screen.getByText('Đã gọi')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
