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

afterEach(cleanup);

it('searches history and opens both authenticated documents with deposit data', async () => {
  vi.mocked(contractDocumentApi.history).mockResolvedValue({ total: 1, size: 20, items: [{
    requestId: 'request-1', contractType: 'ONE_TIME', customerName: 'Example customer', assetNames: 'Bridge A',
    draftFileName: 'draft.docx', signedFileName: 'scan.pdf', depositAmount: 300000,
    depositStatus: 'PAID', depositReference: 'VQR-1', depositConfirmedAt: null,
  }] });
  vi.mocked(contractDocumentApi.draftFile).mockResolvedValue(new Blob(['docx']));
  vi.mocked(contractDocumentApi.signedFile).mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' }));
  render(<QueryClientProvider client={new QueryClient()}><AdminContractHistoryPage /></QueryClientProvider>);

  fireEvent.change(screen.getByRole('textbox', { name: 'Customer, site, or request ID' }), { target: { value: 'Bridge' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() => expect(contractDocumentApi.history).toHaveBeenLastCalledWith('', 'Bridge', 0));
  fireEvent.click(await screen.findByRole('button', { name: 'View details' }));

  const dialog = within(screen.getByRole('dialog'));
  const wordPane = within(dialog.getByRole('region', { name: 'Word document' }));
  const scanPane = within(dialog.getByRole('region', { name: 'Signed scan' }));
  expect(await wordPane.findByText('Word mode viewing')).toBeTruthy();
  expect(await scanPane.findByText('PDF render')).toBeTruthy();
  expect(wordPane.getByText('draft.docx')).toBeTruthy();
  expect(scanPane.getByText('scan.pdf')).toBeTruthy();
  expect(dialog.getByText(/300,000/)).toBeTruthy();
  expect(dialog.getByText('Paid')).toBeTruthy();
  expect(dialog.getByText('VQR-1')).toBeTruthy();
});
