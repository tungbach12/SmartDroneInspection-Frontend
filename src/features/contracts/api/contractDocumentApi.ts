import { api } from '@/shared/api/client';
import type { ServiceRequestType } from './contractApi';

export interface ContractTemplateVersion {
  id: string;
  contractType: ServiceRequestType;
  versionNo: number;
  title: string;
  notes: string | null;
  fileName: string;
  active: boolean;
  createdAt: string;
}

export interface ContractDraftVersion {
  id: string;
  templateVersionId: string;
  draftVersionNo: number;
  fileName: string;
}

export interface RequestDocuments {
  activeTemplate: ContractTemplateVersion | null;
  draft: ContractDraftVersion | null;
  editable: boolean;
}

export interface ContractHistoryEntry {
  requestId: string;
  contractType: ServiceRequestType;
  customerName: string;
  assetNames: string | null;
  draftFileName: string | null;
  signedFileName: string | null;
  depositAmount: number | null;
  depositStatus: string | null;
  depositReference: string | null;
  depositConfirmedAt: string | null;
  invoiceTotal?: number | null;
  refundedTotal?: number | null;
  payoutTotal?: number | null;
  draftFileUrl?: string | null;
  signedFileUrl?: string | null;
}

interface TemplateInput {
  contractType: ServiceRequestType;
  title: string;
  notes: string;
  activate: boolean;
}

const templates = '/admin/contract-templates';
const history = '/admin/contracts/history';
const requestPath = (id: string) => `/contracts/requests/${id}`;
const draftPath = (id: string) => `${requestPath(id)}/contract-draft`;

export const contractDocumentApi = {
  list: (contractType: ServiceRequestType) =>
    api.get<ContractTemplateVersion[]>(templates, { params: { contractType } }).then(({ data }) => data),
  blank: (input: TemplateInput) =>
    api.post<ContractTemplateVersion>(`${templates}/blank`, input).then(({ data }) => data),
  upload: (input: TemplateInput, file: Blob, fileName: string) => {
    const form = new FormData();
    form.append('file', file, fileName);
    Object.entries(input).forEach(([key, value]) => form.append(key, String(value)));
    return api.post<ContractTemplateVersion>(`${templates}/upload`, form).then(({ data }) => data);
  },
  activate: (id: string) =>
    api.post<ContractTemplateVersion>(`${templates}/versions/${id}/activate`).then(({ data }) => data),
  remove: (id: string) => api.delete<void>(`${templates}/versions/${id}`).then(() => undefined),
  templateFile: (id: string) =>
    api.get<Blob>(`/contracts/templates/versions/${id}/file`, { responseType: 'blob' }).then(({ data }) => data),
  request: (id: string) =>
    api.get<RequestDocuments>(`${requestPath(id)}/active-template`).then(({ data }) => data),
  generate: (id: string, expectedDraftId?: string) =>
    api.post<ContractDraftVersion>(`${draftPath(id)}/generate`, undefined, { params: { expectedDraftId } })
      .then(({ data }) => data),
  uploadDraft: (id: string, expectedDraftId: string, file: Blob, fileName: string) => {
    const form = new FormData();
    form.append('file', file, fileName);
    return api.post<ContractDraftVersion>(`${draftPath(id)}/upload`, form, { params: { expectedDraftId } })
      .then(({ data }) => data);
  },
  draftFile: (id: string) =>
    api.get<Blob>(`${draftPath(id)}/file`, { responseType: 'blob' }).then(({ data }) => data),
  signedFile: (id: string) =>
    api.get<Blob>(`${history}/${id}/signed-file`, { responseType: 'blob' }).then(({ data }) => data),
  history: (contractType: ServiceRequestType | '', search: string, page: number) =>
    api.get<{ items: ContractHistoryEntry[]; total: number; size: number }>(history, {
      params: { contractType: contractType || undefined, search, page },
    }).then(({ data }) => data),
};

export function downloadContractFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
