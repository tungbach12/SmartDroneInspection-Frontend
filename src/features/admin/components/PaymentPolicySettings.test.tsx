import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '@/shared/api/client';
import { PaymentPolicySettings } from './PaymentPolicySettings';

vi.mock('@/shared/api/client', () => ({ api: { get: vi.fn(), put: vi.fn() } }));
vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({ locale: 'en', formatDateTime: (time: string) => time }),
}));

const current = {
  advanceDays: 0, planDays: 15, restrictionDays: 30,
  reminders: [{ offset: 30, enabled: true, roles: ['ADMIN'] }],
};

async function setup() {
  const data = { current, defaults: current, history: [
    { id: 'v1', actor: 'admin-1', changedAt: '2026-12-21', policy: current },
  ] };
  vi.mocked(api.get).mockResolvedValue({ data });
  vi.mocked(api.put).mockResolvedValue({ data });
  render(<QueryClientProvider client={new QueryClient()}>
    <PaymentPolicySettings onDirty={vi.fn()} />
  </QueryClientProvider>);
  return await screen.findByText('Save policy') as HTMLButtonElement;
}

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('deletes the reminder without deleting the new-request restriction', async () => {
  const save = await setup();
  fireEvent.click(screen.getByText('Delete'));
  expect(screen.getByText('All reminders are off.')).toBeTruthy();
  fireEvent.click(save);
  await waitFor(() => expect(api.put).toHaveBeenCalledWith(
    '/contracts/admin/finance-settings/payment-policy',
    { ...current, reminders: [] }, { params: { revision: 'v1' } },
  ));
});

it('adds a milestone, rejects duplicate dates and empty recipients, restores defaults', async () => {
  const save = await setup();
  fireEvent.click(screen.getByText('+ Add reminder'));
  const days = screen.getAllByLabelText('Days')[1]!;
  fireEvent.change(days, { target: { value: '30' } });
  expect(save.disabled).toBe(true);
  fireEvent.change(days, { target: { value: '' } });
  expect(save.disabled).toBe(true);
  fireEvent.change(days, { target: { value: '5' } });
  expect(save.disabled).toBe(false);
  fireEvent.click(screen.getAllByLabelText('Customer')[1]!);
  expect(save.disabled).toBe(true);
  fireEvent.click(screen.getAllByLabelText('Manager')[1]!);
  expect(save.disabled).toBe(false);
  fireEvent.click(screen.getByText('Restore defaults'));
  expect(screen.getAllByLabelText('Days')).toHaveLength(1);
  expect(screen.getByText(/admin-1/)).toBeTruthy();
});

it('saves a disabled reminder separately from the escalation thresholds', async () => {
  const save = await setup();
  fireEvent.click(screen.getByLabelText('On'));
  fireEvent.change(screen.getByLabelText('Collection plan'), { target: { value: '32' } });
  expect(save.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Restrict new requests and reconcile'), { target: { value: '45' } });
  fireEvent.change(screen.getByLabelText('Allow Inspector advance'), { target: { value: '4' } });
  fireEvent.click(save);
  await waitFor(() => expect(api.put).toHaveBeenCalledWith(expect.any(String), {
    advanceDays: 4, planDays: 32, restrictionDays: 45,
    reminders: [{ offset: 30, enabled: false, roles: ['ADMIN'] }],
  }, expect.anything()));
});
