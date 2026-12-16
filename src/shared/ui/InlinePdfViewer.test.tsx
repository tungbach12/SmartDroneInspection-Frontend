import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InlinePdfModal, InlinePdfViewer } from './InlinePdfViewer';

const getPageMock = vi.fn();
const destroyMock = vi.fn().mockResolvedValue(undefined);
const renderPromiseMock = vi.fn().mockResolvedValue(undefined);

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(() => ({
    destroy: destroyMock,
    promise: Promise.resolve({
      numPages: 2,
      getPage: getPageMock,
    }),
  })),
}));

vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({
  default: '/mock-pdf.worker.min.mjs',
}));

describe('InlinePdfViewer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPageMock.mockResolvedValue({
      getViewport: ({ scale }: { scale: number }) => ({
        width: 595 * scale,
        height: 842 * scale,
      }),
      render: () => ({
        promise: renderPromiseMock(),
        cancel: vi.fn(),
      }),
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      {} as CanvasRenderingContext2D,
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders PDF pages directly as canvases without browser iframe chrome', async () => {
    const pdfBlob = new Blob(['%PDF-1.4 mock'], { type: 'application/pdf' });
    const { container } = render(
      <InlinePdfViewer blob={pdfBlob} title="Contract deposit receipt" />,
    );

    const viewer = screen.getByTestId('inline-pdf-viewer');
    expect(viewer).toBeTruthy();
    await waitFor(() => {
      expect(container.querySelectorAll('canvas')).toHaveLength(2);
    });
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByText(/2 pages/i)).toBeTruthy();
  });

  it('renders modal wrapper cleanly without iframes', async () => {
    const pdfBlob = new Blob(['%PDF-1.4 mock'], { type: 'application/pdf' });
    render(
      <InlinePdfModal
        open
        onClose={vi.fn()}
        title="Contract deposit receipt"
        fileName="contract-deposit-receipt-c08d80aa.pdf"
        blob={pdfBlob}
        src="blob:mock-pdf"
      />,
    );

    expect(screen.getByText('Contract deposit receipt')).toBeTruthy();
    expect(screen.getByText('contract-deposit-receipt-c08d80aa.pdf')).toBeTruthy();
    await waitFor(() => {
      expect(document.querySelectorAll('canvas')).toHaveLength(2);
    });
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('renders image preview inside modal with image download filename when isImage is true', () => {
    render(
      <InlinePdfModal
        open
        onClose={vi.fn()}
        title="Drone photo #1"
        src="blob:mock-drone-photo"
        isImage
      />,
    );

    const img = screen.getByRole('img', { name: 'Drone photo #1' }) as HTMLImageElement;
    expect(img.src).toBe('blob:mock-drone-photo');
    const downloadLink = screen.getByRole('link', { name: /download/i });
    expect(downloadLink.getAttribute('download')).toBe('drone-photo-#1.png');
    expect(document.querySelector('iframe')).toBeNull();
  });
});
