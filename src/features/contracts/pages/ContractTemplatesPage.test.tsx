import { useEffect, useImperativeHandle, type Ref } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import type { DocxEmbeddedEditorHandle } from '@/shared/ui/DocxEmbeddedEditor';
import ContractTemplatesPage from './ContractTemplatesPage';
import ContractTemplateEditorPage from './ContractTemplateEditorPage';
import { contractDocumentApi, type ContractTemplateVersion } from '../api/contractDocumentApi';
import recurringStarter from '../templates/hop-dong-kiem-dinh-dinh-ky.docx?url';

vi.mock('../api/contractDocumentApi', () => ({
  contractDocumentApi: { list: vi.fn(), templateFile: vi.fn(), activate: vi.fn(), blank: vi.fn(), upload: vi.fn() },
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

it('opens the recurring starter and only saves a new inactive version after editing', async () => {
  vi.mocked(contractDocumentApi.list).mockResolvedValue([]);
  const fetchStarter = vi.fn().mockResolvedValue(new Response(new Blob(['starter'])));
  vi.stubGlobal('fetch', fetchStarter);

  renderTemplates();
  fireEvent.click(screen.getByRole('tab', { name: 'Recurring' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Activate uploaded version' }));
  fireEvent.click(screen.getByRole('link', { name: 'Use starter template' }));
  expect(await screen.findByRole('heading', { name: 'Recurring inspection contract' })).toBeTruthy();
  await screen.findByText('Word editor');

  expect(fetchStarter).toHaveBeenCalledWith(recurringStarter);
  expect(contractDocumentApi.blank).not.toHaveBeenCalled();
  expect(contractDocumentApi.upload).not.toHaveBeenCalled();
  const save = screen.getByRole('button', { name: 'Save new version' });
  await waitFor(() => expect(save).toHaveProperty('disabled', false));
  fireEvent.click(save);
  await waitFor(() => expect(contractDocumentApi.upload).toHaveBeenCalledWith(
    { contractType: 'RECURRING', title: 'Recurring inspection contract', notes: '', activate: false },
    expect.any(Blob), 'hop-dong-kiem-dinh-dinh-ky.docx',
  ));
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
