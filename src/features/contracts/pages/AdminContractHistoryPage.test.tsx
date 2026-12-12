import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import AdminContractHistoryPage from './AdminContractHistoryPage';
import { contractDocumentApi } from '../api/contractDocumentApi';

vi.mock('../api/contractDocumentApi', () => ({
  contractDocumentApi: { history: vi.fn(), draftFile: vi.fn(), signedFile: vi.fn() },
}));
vi.mock('@/shared/ui/DocxEmbeddedEditor', () => ({
  default: ({ mode }: { mode: string }) => <div>Word mode {mode}</div>,
}));
vi.mock('@/shared/ui/InlinePdfViewer', () => ({
  InlinePdfViewer: () => <div>PDF render</div>,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('uses the shared pagination footer with server page indexes', async () => {
  vi.mocked(contractDocumentApi.history).mockResolvedValue({ total: 21, size: 20, items: [] });
  render(<QueryClientProvider client={new QueryClient()}><AdminContractHistoryPage /></QueryClientProvider>);

  expect(await screen.findByText('Showing 1–20 of 21')).toBeTruthy();
  const footer = within(screen.getByRole('navigation', { name: 'Contract history pagination' }));
  fireEvent.click(footer.getByRole('button', { name: 'Go to page 2' }));

  expect(await screen.findByText('Showing 21–21 of 21')).toBeTruthy();
  expect(contractDocumentApi.history).toHaveBeenLastCalledWith('', '', 1);
});

it('searches by the short request ID as displayed in the table', async () => {
  vi.mocked(contractDocumentApi.history).mockResolvedValue({ total: 0, size: 20, items: [] });
  render(<QueryClientProvider client={new QueryClient()}><AdminContractHistoryPage /></QueryClientProvider>);

  const search = screen.getByRole('textbox', { name: 'Customer name, site name/code, or request ID' });
  fireEvent.change(search, { target: { value: ' #22aaf6d7 ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));

  await waitFor(() => expect(contractDocumentApi.history).toHaveBeenLastCalledWith('', '22aaf6d7', 0));
});

it('searches with one letter and restores the list when the search is cleared', async () => {
  vi.mocked(contractDocumentApi.history).mockImplementation(async (_, search) => ({
    total: search ? 0 : 1,
    size: 20,
    items: search ? [] : [{
      requestId: 'request-1', contractType: 'ONE_TIME', customerName: 'Example customer', assetNames: 'Site A',
      draftFileName: 'draft.docx', signedFileName: null, depositAmount: null,
      depositStatus: null, depositReference: null, depositConfirmedAt: null,
    }],
  }));
  render(<QueryClientProvider client={new QueryClient()}><AdminContractHistoryPage /></QueryClientProvider>);
  await screen.findByText('Site A');

  const search = screen.getByRole('textbox', { name: 'Customer name, site name/code, or request ID' });
  const submit = screen.getByRole('button', { name: 'Search' });
  fireEvent.change(search, { target: { value: ' j ' } });
  fireEvent.click(submit);
  expect(await screen.findByText('No matching contracts.')).toBeTruthy();
  expect(search.getAttribute('aria-invalid')).not.toBe('true');
  expect(contractDocumentApi.history).toHaveBeenLastCalledWith('', 'j', 0);

  fireEvent.change(search, { target: { value: '' } });
  expect(await screen.findByText('Site A')).toBeTruthy();
});

it('shows one file status and opens the signed copy before the Word draft', async () => {
  vi.mocked(contractDocumentApi.history).mockResolvedValue({ total: 1, size: 20, items: [{
    requestId: 'request-1', contractType: 'ONE_TIME', customerName: 'Example customer', assetNames: 'Bridge A',
    draftFileName: 'draft.docx', signedFileName: 'scan.pdf', depositAmount: 300000,
    depositStatus: 'PAID', depositReference: 'VQR-1', depositConfirmedAt: null,
  }] });
  vi.mocked(contractDocumentApi.draftFile).mockResolvedValue(new Blob(['docx']));
  vi.mocked(contractDocumentApi.signedFile).mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' }));
  render(<QueryClientProvider client={new QueryClient()}><AdminContractHistoryPage /></QueryClientProvider>);

  fireEvent.change(screen.getByRole('textbox', { name: 'Customer name, site name/code, or request ID' }), { target: { value: 'Bridge' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() => expect(contractDocumentApi.history).toHaveBeenLastCalledWith('', 'Bridge', 0));
  const row = within(await screen.findByRole('row', { name: /Bridge A/ }));
  expect(row.getByText('Signed copy')).toBeTruthy();
  expect(row.queryByText('Draft')).toBeNull();
  fireEvent.click(row.getByRole('button', { name: 'View details' }));

  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByRole('tab', { name: 'Signed copy', selected: true })).toBeTruthy();
  const scanPane = within(dialog.getByRole('tabpanel', { name: 'Signed copy' }));
  expect(await scanPane.findByText('PDF render')).toBeTruthy();
  expect(scanPane.getByText('scan.pdf')).toBeTruthy();
  expect(contractDocumentApi.draftFile).not.toHaveBeenCalled();
  expect(dialog.getByText(/300,000/)).toBeTruthy();
  expect(dialog.getByText('Paid')).toBeTruthy();
  expect(dialog.getByText('VQR-1')).toBeTruthy();

  fireEvent.click(dialog.getByRole('tab', { name: 'Word draft' }));
  const wordPane = within(dialog.getByRole('tabpanel', { name: 'Word draft' }));
  expect(await wordPane.findByText('Word mode viewing')).toBeTruthy();
  expect(wordPane.getByText('draft.docx')).toBeTruthy();
  expect(dialog.queryByText('PDF render')).toBeNull();
});

it('opens the Word draft when the contract has no signed copy', async () => {
  vi.mocked(contractDocumentApi.history).mockResolvedValue({ total: 1, size: 20, items: [{
    requestId: 'request-2', contractType: 'RECURRING', customerName: 'Example customer', assetNames: 'Bridge B',
    draftFileName: 'draft.docx', signedFileName: null, depositAmount: null,
    depositStatus: null, depositReference: null, depositConfirmedAt: null,
  }] });
  vi.mocked(contractDocumentApi.draftFile).mockResolvedValue(new Blob(['docx']));
  render(<QueryClientProvider client={new QueryClient()}><AdminContractHistoryPage /></QueryClientProvider>);

  const row = within(await screen.findByRole('row', { name: /Bridge B/ }));
  expect(row.getByText('Draft')).toBeTruthy();
  expect(row.queryByText('Signed copy')).toBeNull();
  fireEvent.click(row.getByRole('button', { name: 'View details' }));

  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByRole('tab', { name: 'Word draft', selected: true })).toBeTruthy();
  expect(await dialog.findByText('Word mode viewing')).toBeTruthy();
  expect(contractDocumentApi.signedFile).not.toHaveBeenCalled();
});
