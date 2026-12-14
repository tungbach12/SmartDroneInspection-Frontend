import { useEffect, useImperativeHandle, type Ref } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import type { DocxEmbeddedEditorHandle } from '@/shared/ui/DocxEmbeddedEditor';
import ContractTemplatesPage from './ContractTemplatesPage';
import ContractTemplateEditorPage from './ContractTemplateEditorPage';
import { contractDocumentApi, type ContractTemplateVersion } from '../api/contractDocumentApi';

vi.mock('../api/contractDocumentApi', () => ({
  contractDocumentApi: {
    list: vi.fn(),
    templateFile: vi.fn(),
    activate: vi.fn(),
    remove: vi.fn(),
    blank: vi.fn(),
    upload: vi.fn(),
  },
}));
vi.mock('@/shared/ui/DocxEmbeddedEditor', () => ({
  default: function Editor({ ref, onReady }: { ref: Ref<DocxEmbeddedEditorHandle>; onReady: () => void }) {
    useImperativeHandle(ref, () => ({ exportDocx: async () => new Blob(['edited']) }), []);
    useEffect(onReady, [onReady]);
    return <div>Word editor</div>;
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function renderTemplates(path = '/admin/contract-templates') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="admin" element={<><header>Admin navigation</header><Outlet /></>}>
            <Route path="contract-templates" element={<ContractTemplatesPage />} />
            <Route path="contract-templates/edit/:versionId?" element={<ContractTemplateEditorPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('opens a saved DOCX as a page and returns to the list after saving a new version', async () => {
  const version: ContractTemplateVersion = {
    id: 'template-1', contractType: 'ONE_TIME', versionNo: 1, title: 'Bridge contract',
    notes: null, fileName: 'bridge.docx', active: true, createdAt: '2026-12-12T00:00:00Z',
  };
  vi.mocked(contractDocumentApi.list).mockImplementation(async (type) => type === 'ONE_TIME' ? [version] : []);
  vi.mocked(contractDocumentApi.templateFile).mockResolvedValue(new Blob(['original']));
  vi.mocked(contractDocumentApi.upload).mockResolvedValue({ ...version, id: 'template-2', versionNo: 2 });
  renderTemplates();

  expect(await screen.findByText('v1 · Bridge contract')).toBeTruthy();
  expect(screen.queryByText('Contract data placeholders')).toBeNull();
  fireEvent.click(screen.getByRole('link', { name: 'Open and edit' }));
  expect(await screen.findByRole('heading', { name: 'v1 · Bridge contract' })).toBeTruthy();
  expect(screen.getByText('Admin navigation')).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(contractDocumentApi.templateFile).toHaveBeenCalledWith('template-1');
  await screen.findByText('Word editor');
  const save = screen.getByRole('button', { name: 'Save new version' });
  await waitFor(() => expect(save).toHaveProperty('disabled', false));
  fireEvent.click(save);
  await waitFor(() => expect(contractDocumentApi.upload).toHaveBeenCalledWith(
    { contractType: 'ONE_TIME', title: 'Bridge contract', notes: '', activate: false },
    expect.any(Blob), 'bridge.docx',
  ));
  expect(await screen.findByRole('heading', { name: 'Contract templates' })).toBeTruthy();
});

it('uploads a .docx directly with optional notes and removes starter and blank template controls', async () => {
  vi.mocked(contractDocumentApi.list).mockResolvedValue([]);
  vi.mocked(contractDocumentApi.upload).mockResolvedValue({
    id: 'template-3',
    contractType: 'RECURRING',
    versionNo: 1,
    title: 'recurring inspection template',
    notes: null,
    fileName: 'recurring_inspection_template.docx',
    active: true,
    createdAt: '2026-12-12T00:00:00Z',
  });

  renderTemplates();
  expect(screen.queryByRole('link', { name: /Use starter template/i })).toBeNull();
  expect(screen.queryByRole('button', { name: /Create blank/i })).toBeNull();
  expect(screen.getByLabelText(/Notes \(optional\)/i)).toBeTruthy();

  fireEvent.click(screen.getByRole('tab', { name: 'Recurring' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Activate uploaded version' }));

  const fileInput = screen.getByLabelText('Template .docx file');
  const file = new File(['docx-bytes'], 'recurring_inspection_template.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  fireEvent.change(fileInput, { target: { files: [file] } });

  await waitFor(() =>
    expect(contractDocumentApi.upload).toHaveBeenCalledWith(
      {
        contractType: 'RECURRING',
        title: 'recurring inspection template',
        notes: '',
        activate: true,
      },
      file,
      'recurring_inspection_template.docx',
    ),
  );
  expect(await screen.findByRole('tab', { name: 'Recurring', selected: true })).toBeTruthy();
});

it('loads a saved recurring version from a direct editor link and returns to the recurring tab', async () => {
  const version: ContractTemplateVersion = {
    id: 'template-2', contractType: 'RECURRING', versionNo: 2, title: 'Quarterly bridge inspections',
    notes: null, fileName: 'quarterly.docx', active: false, createdAt: '2026-12-12T00:00:00Z',
  };
  vi.mocked(contractDocumentApi.list).mockResolvedValue([version]);
  vi.mocked(contractDocumentApi.templateFile).mockResolvedValue(new Blob(['original']));
  renderTemplates('/admin/contract-templates/edit/template-2?type=RECURRING');

  expect(await screen.findByRole('heading', { name: 'v2 · Quarterly bridge inspections' })).toBeTruthy();
  expect(contractDocumentApi.list).toHaveBeenCalledWith('RECURRING');
  fireEvent.click(screen.getByRole('link', { name: 'Back to templates' }));
  expect(await screen.findByRole('tab', { name: 'Recurring', selected: true })).toBeTruthy();
  expect(contractDocumentApi.upload).not.toHaveBeenCalled();
});

it('soft deletes an inactive version after confirmation while keeping the active version protected', async () => {
  const activeVersion: ContractTemplateVersion = {
    id: 'template-active',
    contractType: 'ONE_TIME',
    versionNo: 2,
    title: 'Active v2',
    notes: null,
    fileName: 'active.docx',
    active: true,
    createdAt: '2026-12-13T00:00:00Z',
  };
  const oldVersion: ContractTemplateVersion = {
    id: 'template-old',
    contractType: 'ONE_TIME',
    versionNo: 1,
    title: 'Old v1',
    notes: null,
    fileName: 'old.docx',
    active: false,
    createdAt: '2026-12-12T00:00:00Z',
  };
  vi.mocked(contractDocumentApi.list)
    .mockResolvedValueOnce([activeVersion, oldVersion])
    .mockResolvedValue([activeVersion]);
  vi.mocked(contractDocumentApi.remove).mockResolvedValue(undefined);

  renderTemplates();
  expect(await screen.findByText('v2 · Active v2')).toBeTruthy();

  const deleteButtons = screen.getAllByRole('button', { name: 'Delete version' });
  expect(deleteButtons).toHaveLength(2);
  expect(deleteButtons[0]).toHaveProperty('disabled', true);
  expect(deleteButtons[1]).toHaveProperty('disabled', false);

  fireEvent.click(deleteButtons[1]!);
  expect(await screen.findByRole('dialog')).toBeTruthy();
  const confirmButtons = screen.getAllByRole('button', { name: 'Delete version' });
  fireEvent.click(confirmButtons[confirmButtons.length - 1]!);

  await waitFor(() => expect(contractDocumentApi.remove).toHaveBeenCalledWith('template-old'));
  await waitFor(() => expect(screen.queryByText('v1 · Old v1')).toBeNull());
});
