import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ManagerContractUploadStep } from './ManagerContractUploadStep';
import { contractDocumentApi } from '../../api/contractDocumentApi';
import type { ServiceRequest } from '../../api/contractApi';

vi.mock('../../api/contractDocumentApi', () => ({
  contractDocumentApi: { request: vi.fn(), generate: vi.fn(), draftFile: vi.fn(), uploadDraft: vi.fn() },
}));
vi.mock('../../hooks/useContracts', () => ({ useUploadSignedContract: () => ({ isPending: false }) }));
vi.mock('../../shared/ContractWordDialog', () => ({
  ContractWordDialog: ({ onSave }: { onSave: (blob: Blob) => Promise<void> }) => (
    <button onClick={() => void onSave(new Blob(['edited']))}>Save draft</button>
  ),
}));

afterEach(cleanup);

it('generates and revises a Word draft while signed-scan upload remains available', async () => {
  const draft = { id: 'draft-1', templateVersionId: 'version-1', fileName: 'draft.docx', draftVersionNo: 1 };
  vi.mocked(contractDocumentApi.request).mockResolvedValue({ editable: true, draft: null, activeTemplate: {
    id: 'version-1', contractType: 'ONE_TIME', title: 'Bridge', notes: null, fileName: 'bridge.docx',
    versionNo: 3, active: true, createdAt: '2026-12-12T00:00:00Z',
  } });
  vi.mocked(contractDocumentApi.generate).mockResolvedValue(draft);
  vi.mocked(contractDocumentApi.draftFile).mockResolvedValue(new Blob(['test']));
  vi.mocked(contractDocumentApi.uploadDraft).mockResolvedValue({ ...draft, id: 'draft-2', draftVersionNo: 2 });
  const request = { id: 'request-1', status: 'ACCEPTED', occurrences: [] } as unknown as ServiceRequest;
  render(<QueryClientProvider client={new QueryClient()}>
    <ManagerContractUploadStep request={request} onChanged={vi.fn()} onError={vi.fn()} />
  </QueryClientProvider>);

  fireEvent.click(await screen.findByRole('button', { name: 'Draft from template v3' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Save draft' }));
  await waitFor(() => expect(contractDocumentApi.uploadDraft).toHaveBeenCalledWith(
    'request-1', 'draft-1', expect.any(Blob), 'draft.docx',
  ));
  expect(screen.getByRole('button', { name: 'Upload signed scan' })).toBeTruthy();
});
