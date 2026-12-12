import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ContractTemplatesPage from './ContractTemplatesPage';
import { contractDocumentApi, type ContractTemplateVersion } from '../api/contractDocumentApi';
import recurringStarter from '../templates/hop-dong-kiem-dinh-dinh-ky.docx?url';

vi.mock('../api/contractDocumentApi', () => ({
  contractDocumentApi: { list: vi.fn(), templateFile: vi.fn(), activate: vi.fn(), blank: vi.fn(), upload: vi.fn() },
}));
vi.mock('../shared/ContractWordDialog', () => ({
  ContractWordDialog: ({ onSave }: { onSave: (blob: Blob) => Promise<void> }) => (
    <button onClick={() => void onSave(new Blob(['edited']))}>Save as new version</button>
  ),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it('opens an existing DOCX, saves another version, and switches contract type', async () => {
  const version: ContractTemplateVersion = {
    id: 'template-1', contractType: 'ONE_TIME', versionNo: 1, title: 'Bridge contract',
    notes: null, fileName: 'bridge.docx', active: true, createdAt: '2026-12-12T00:00:00Z',
  };
  vi.mocked(contractDocumentApi.list).mockImplementation(async (type) => type === 'ONE_TIME' ? [version] : []);
  vi.mocked(contractDocumentApi.templateFile).mockResolvedValue(new Blob(['original']));
  vi.mocked(contractDocumentApi.upload).mockResolvedValue({ ...version, id: 'template-2', versionNo: 2 });
  render(<QueryClientProvider client={new QueryClient()}><ContractTemplatesPage /></QueryClientProvider>);

  expect(await screen.findByText('v1 · Bridge contract')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Open and edit' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Save as new version' }));
  await waitFor(() => expect(contractDocumentApi.upload).toHaveBeenCalledWith(
    { contractType: 'ONE_TIME', title: 'Bridge contract', notes: '', activate: false },
    expect.any(Blob), 'bridge.docx',
  ));
  fireEvent.click(screen.getByRole('tab', { name: 'Recurring' }));
  expect(await screen.findByText('No templates yet.')).toBeTruthy();
});

it('opens the recurring starter and only saves a new inactive version after editing', async () => {
  vi.mocked(contractDocumentApi.list).mockResolvedValue([]);
  const fetchStarter = vi.fn().mockResolvedValue(new Response(new Blob(['starter'])));
  vi.stubGlobal('fetch', fetchStarter);

  render(<QueryClientProvider client={new QueryClient()}><ContractTemplatesPage /></QueryClientProvider>);

  expect(within(screen.getByRole('region', { name: 'Pricing and deposit' }))
    .getByRole('button', { name: 'Copy {{quoteBreakdown}}' })).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'Recurring' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Activate uploaded version' }));
  fireEvent.click(screen.getByRole('button', { name: 'Use starter template' }));
  const save = await screen.findByRole('button', { name: 'Save as new version' });

  expect(fetchStarter).toHaveBeenCalledWith(recurringStarter);
  expect(contractDocumentApi.blank).not.toHaveBeenCalled();
  expect(contractDocumentApi.upload).not.toHaveBeenCalled();
  fireEvent.click(save);
  await waitFor(() => expect(contractDocumentApi.upload).toHaveBeenCalledWith(
    { contractType: 'RECURRING', title: 'Recurring inspection contract', notes: '', activate: false },
    expect.any(Blob), 'hop-dong-kiem-dinh-dinh-ky.docx',
  ));
});
