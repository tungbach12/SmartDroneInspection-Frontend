import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ManagerContractUploadStep } from './ManagerContractUploadStep';
import { contractDocumentApi } from '../../api/contractDocumentApi';
import type { ServiceRequest } from '../../api/contractApi';

const uploadSignedMutateAsync = vi.fn().mockResolvedValue({});
const downloadSignedMutateAsync = vi.fn().mockResolvedValue(new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }));

vi.mock('../../api/contractDocumentApi', () => ({
  contractDocumentApi: {
    request: vi.fn(),
    generate: vi.fn(),
    draftFile: vi.fn(),
    uploadDraft: vi.fn(),
    templateFile: vi.fn(),
  },
}));
vi.mock('../../hooks/useContracts', () => ({
  useUploadSignedContract: () => ({ isPending: false, mutateAsync: uploadSignedMutateAsync }),
  useDownloadSignedContract: () => ({ isPending: false, mutateAsync: downloadSignedMutateAsync }),
}));
vi.mock('../../shared/ContractWordDialog', () => ({
  ContractWordDialog: ({ onSave }: { onSave: (blob: Blob) => Promise<void> }) => (
    <button onClick={() => void onSave(new Blob(['edited']))}>Save draft</button>
  ),
}));
vi.mock('../../shared/ContractDepositCard', () => ({
  ContractDepositCard: () => null,
}));
vi.mock('@/shared/ui/InlinePdfViewer', () => ({
  InlinePdfViewer: ({ title }: { title: string }) => <div data-testid="inline-pdf-viewer">{title}</div>,
}));

const origCreateObjectUrl = URL.createObjectURL;
const origRevokeObjectUrl = URL.revokeObjectURL;

beforeEach(() => {
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:preview-scan'),
    writable: true,
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: vi.fn(),
    writable: true,
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  uploadSignedMutateAsync.mockClear();
  downloadSignedMutateAsync.mockClear();
  vi.clearAllMocks();
  Object.defineProperty(URL, 'createObjectURL', { value: origCreateObjectUrl, writable: true, configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: origRevokeObjectUrl, writable: true, configurable: true });
});

it('generates and revises a Word draft while keeping template download and signed-scan upload accessible', async () => {
  const activeTemplate = {
    id: 'version-1',
    contractType: 'ONE_TIME' as const,
    title: 'Bridge',
    notes: null,
    fileName: 'bridge-template.docx',
    versionNo: 3,
    active: true,
    createdAt: '2026-12-12T00:00:00Z',
  };
  const draftV1 = { id: 'draft-1', templateVersionId: 'version-1', fileName: 'draft.docx', draftVersionNo: 1 };
  const draftV2 = { ...draftV1, id: 'draft-2', draftVersionNo: 2 };
  let currentDraft: typeof draftV1 | null = null;
  vi.mocked(contractDocumentApi.request).mockImplementation(async () => ({
    editable: true,
    draft: currentDraft,
    activeTemplate,
  }));
  vi.mocked(contractDocumentApi.generate).mockImplementation(async () => {
    currentDraft = draftV1;
    return draftV1;
  });
  vi.mocked(contractDocumentApi.draftFile).mockResolvedValue(new Blob(['test']));
  vi.mocked(contractDocumentApi.templateFile).mockResolvedValue(new Blob(['template']));
  vi.mocked(contractDocumentApi.uploadDraft).mockImplementation(async () => {
    currentDraft = draftV2;
    return draftV2;
  });
  const request = {
    id: 'request-1',
    status: 'ACCEPTED',
    occurrences: [],
    currentQuote: {
      id: 'q-1',
      firstOccurrenceStartAt: '2026-12-30T01:00:00Z',
      firstOccurrenceEndAt: '2026-12-30T03:00:00Z',
      currency: 'VND',
      pricePerOccurrenceVnd: 2500000,
    },
  } as unknown as ServiceRequest;
  render(<QueryClientProvider client={new QueryClient()}>
    <ManagerContractUploadStep request={request} onChanged={vi.fn()} onError={vi.fn()} />
  </QueryClientProvider>);

  expect(await screen.findByRole('button', { name: 'Download template' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Create from template' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Save draft' }));
  await waitFor(() => expect(contractDocumentApi.uploadDraft).toHaveBeenCalledWith(
    'request-1', 'draft-1', expect.any(Blob), 'draft.docx',
  ));
  expect(await screen.findByText('Draft')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Download draft' })).toBeTruthy();
  expect(screen.queryByText('Quoted scope')).toBeNull();
  expect(screen.queryByText('Legal basis & terms')).toBeNull();
  expect(screen.getByRole('button', { name: 'Upload signed scan' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Confirm upload' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'More template actions' }));
  expect(screen.getByRole('menuitem', { name: 'Download template' })).toBeTruthy();
  expect(screen.getByRole('menuitem', { name: 'Reset from template' })).toBeTruthy();
});

it('reveals Confirm upload only after picking a signed scan file and submits it', async () => {
  vi.mocked(contractDocumentApi.request).mockResolvedValue({ editable: true, draft: null, activeTemplate: null });
  const request = {
    id: 'request-2',
    status: 'ACCEPTED',
    occurrences: [],
  } as unknown as ServiceRequest;
  const onChanged = vi.fn();

  render(<QueryClientProvider client={new QueryClient()}>
    <ManagerContractUploadStep request={request} onChanged={onChanged} onError={vi.fn()} />
  </QueryClientProvider>);

  await screen.findByText(/No active template yet/);
  expect(screen.getByRole('button', { name: 'Upload signed scan' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Confirm upload' })).toBeNull();

  const file = new File(['%PDF-1.4\n%%EOF'], 'signed-paper.pdf', { type: 'application/pdf' });
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });

  expect(screen.getByText('signed-paper.pdf')).toBeTruthy();
  expect(screen.getByText('14 B · PDF')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'View' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Remove selected file' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Change file' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'View' }));
  expect(await screen.findByTestId('inline-pdf-viewer')).toBeTruthy();
  const closeButton = screen.getAllByRole('button', { name: 'Close' }).at(-1);
  if (!closeButton) throw new Error('Expected Close button in preview dialog');
  fireEvent.click(closeButton);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

  fireEvent.click(screen.getByRole('button', { name: 'Confirm upload' }));

  await waitFor(() => expect(uploadSignedMutateAsync).toHaveBeenCalledWith(file));
  expect(onChanged).toHaveBeenCalled();
});

it('hides Word draft controls once the signed contract scan is recorded', () => {
  const request = {
    id: 'request-3',
    status: 'CONTRACT_SIGNED',
    contractFileName: 'signed.pdf',
    occurrences: [],
  } as unknown as ServiceRequest;

  render(
    <QueryClientProvider client={new QueryClient()}>
      <ManagerContractUploadStep request={request} onChanged={vi.fn()} onError={vi.fn()} />
    </QueryClientProvider>,
  );

  expect(screen.getByText('Signed scan recorded')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'View' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Download signed contract' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'More signed scan actions' })).toBeTruthy();
  expect(screen.queryByText(/Word draft/)).toBeNull();
  expect(screen.queryByText('Edit from template')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Download draft' })).toBeNull();
});
