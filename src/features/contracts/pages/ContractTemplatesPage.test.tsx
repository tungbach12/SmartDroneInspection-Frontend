import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ContractTemplatesPage from './ContractTemplatesPage';
import { contractDocumentApi, type ContractTemplateVersion } from '../api/contractDocumentApi';

vi.mock('../api/contractDocumentApi', () => ({
  contractDocumentApi: { list: vi.fn(), templateFile: vi.fn(), activate: vi.fn(), blank: vi.fn(), upload: vi.fn() },
}));
vi.mock('../shared/ContractWordDialog', () => ({
  ContractWordDialog: ({ onSave }: { onSave: (blob: Blob) => Promise<void> }) => (
    <button onClick={() => void onSave(new Blob(['edited']))}>Save as new version</button>
  ),
}));

afterEach(cleanup);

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
