import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssignmentsLedger } from './AssignmentsLedger';
import type { InspectionListItem } from '../api/inspectionApi';

describe('AssignmentsLedger', () => {
  afterEach(() => {
    cleanup();
  });

  it('keeps acceptance badge primary and renders operational state as quiet secondary text', () => {
    const rows: InspectionListItem[] = [
      {
        id: 'insp-pending',
        ownerCustomerId: 'cust-1',
        assetId: 'asset-1',
        assetName: 'Wind Turbine Unit WTG-07',
        assetCode: 'WT-07',
        assetLocation: 'Tuy Phong, Binh Thuan',
        inspectorId: 'ins-1',
        plannedStartAt: '2026-12-26T01:00:00Z',
        plannedEndAt: '2026-12-28T10:00:00Z',
        status: 'SCHEDULED',
        assignmentStatus: 'PENDING_ACCEPTANCE',
        reportId: null,
        reportStatus: null,
        reportVersionNo: null,
        pendingAction: 'NONE',
        createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
      },
      {
        id: 'insp-accepted',
        ownerCustomerId: 'cust-1',
        assetId: 'asset-2',
        assetName: 'Cau Nhat Tan',
        assetCode: 'BRIDGE-01',
        inspectorId: 'ins-1',
        plannedStartAt: '2026-12-20T01:00:00Z',
        plannedEndAt: '2026-12-20T03:00:00Z',
        status: 'SCHEDULED',
        assignmentStatus: 'ACCEPTED',
        reportId: null,
        reportStatus: null,
        reportVersionNo: null,
        pendingAction: 'NONE',
        createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
      },
    ];
    rows.push({
      ...rows[0]!,
      id: 'insp-cancelled',
      assetName: 'Cancelled inspection',
      assetCode: 'BRIDGE-02',
      plannedStartAt: '2026-12-21T01:00:00Z',
      plannedEndAt: '2026-12-21T03:00:00Z',
      status: 'CANCELLED',
      assignmentStatus: 'DECLINED',
    });

    const onAccept = vi.fn();
    const { container } = render(
      <AssignmentsLedger
        rows={rows}
        onAccept={onAccept}
        onDecline={vi.fn()}
        onOverview={vi.fn()}
        onOpen={vi.fn()}
      />,
    );

    expect(screen.getByText('Pending acceptance')).toBeTruthy();
    expect(screen.getByText('Accepted')).toBeTruthy();
    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.getAllByText('Scheduled')).toHaveLength(2);
    expect(screen.getByText(/Dec 26\s*[–-]\s*Dec 28,\s*2026/)).toBeTruthy();

    expect(container.querySelectorAll('.MuiChip-root')).toHaveLength(6);

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(onAccept).toHaveBeenCalledWith('insp-pending');

    fireEvent.click(screen.getByRole('tab', { name: /Declined/ }));
    expect(screen.queryByText('Cancelled inspection')).toBeNull();
  });

  it('keeps active accepted missions ahead of completed ones and pins a newly accepted row first on Open', () => {
    const base: InspectionListItem = {
      id: 'base',
      ownerCustomerId: 'cust-1',
      assetId: 'asset-1',
      assetName: 'Asset',
      assetCode: 'AST-1',
      inspectorId: 'ins-1',
      plannedStartAt: '2026-12-20T01:00:00Z',
      plannedEndAt: '2026-12-20T03:00:00Z',
      status: 'SCHEDULED',
      assignmentStatus: 'ACCEPTED',
      reportId: null,
      reportStatus: null,
      reportVersionNo: null,
      pendingAction: 'NONE',
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    };

    const pendingRow: InspectionListItem = {
      ...base,
      id: 'insp-dau-tieng',
      assetName: 'Dau Tieng Solar',
      assetCode: 'TH-SOLAR-02',
      plannedStartAt: '2026-12-29T02:00:00Z',
      status: 'SCHEDULED',
      assignmentStatus: 'PENDING_ACCEPTANCE',
    };
    const activeRow: InspectionListItem = {
      ...base,
      id: 'insp-later-scheduled',
      assetName: 'Later Scheduled Bridge',
      assetCode: 'BR-LATER',
      plannedStartAt: '2027-01-10T01:00:00Z',
      status: 'SCHEDULED',
      assignmentStatus: 'ACCEPTED',
    };
    const completedFutureSeed: InspectionListItem = {
      ...base,
      id: 'insp-crescent-completed',
      assetName: 'Crescent Plaza Completed',
      assetCode: 'CR-MALL-01',
      plannedStartAt: '2027-01-05T01:00:00Z',
      status: 'COMPLETED',
      reportStatus: 'PUBLISHED',
      assignmentStatus: 'ACCEPTED',
    };

    const onAccept = vi.fn();
    const onOpen = vi.fn();
    const { rerender } = render(
      <AssignmentsLedger
        rows={[completedFutureSeed, activeRow, pendingRow]}
        onAccept={onAccept}
        onDecline={vi.fn()}
        onOverview={vi.fn()}
        onOpen={onOpen}
      />,
    );

    const rowsBefore = screen.getAllByRole('row').slice(1);
    expect(rowsBefore.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Dau Tieng Solar'),
      expect.stringContaining('Later Scheduled Bridge'),
      expect.stringContaining('Crescent Plaza Completed'),
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(onAccept).toHaveBeenCalledWith('insp-dau-tieng');

    rerender(
      <AssignmentsLedger
        rows={[
          completedFutureSeed,
          activeRow,
          { ...pendingRow, assignmentStatus: 'ACCEPTED' },
        ]}
        onAccept={onAccept}
        onDecline={vi.fn()}
        onOverview={vi.fn()}
        onOpen={onOpen}
      />,
    );

    const rowsAfter = screen.getAllByRole('row').slice(1);
    expect(rowsAfter[0]?.textContent).toContain('Dau Tieng Solar');
    expect(rowsAfter[1]?.textContent).toContain('Later Scheduled Bridge');
    expect(rowsAfter[2]?.textContent).toContain('Crescent Plaza Completed');

    const openButtons = screen.getAllByRole('button', { name: 'Open' });
    fireEvent.click(openButtons[0]!);
    expect(onOpen).toHaveBeenCalledWith('insp-dau-tieng');
  });

  it('loads the asset photo thumbnail variant for assignments with an asset photo', () => {
    const rowWithPhoto: InspectionListItem = {
      id: 'insp-thumb',
      ownerCustomerId: 'cust-1',
      assetId: 'asset-1',
      assetName: 'Nha dan',
      assetCode: 'AST-AGYZW',
      assetPhotoDocumentId: 'doc-99',
      inspectorId: 'ins-1',
      plannedStartAt: '2026-12-26T01:00:00Z',
      plannedEndAt: '2026-12-26T03:00:00Z',
      status: 'SCHEDULED',
      assignmentStatus: 'ACCEPTED',
      reportId: null,
      reportStatus: null,
      reportVersionNo: null,
      pendingAction: 'NONE',
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    };

    const { container } = render(
      <AssignmentsLedger
        rows={[rowWithPhoto]}
        onAccept={vi.fn()}
        onDecline={vi.fn()}
        onOverview={vi.fn()}
        onOpen={vi.fn()}
      />,
    );

    expect(
      container.querySelector(
        'img[data-src="/inspections/insp-thumb/asset-photos/doc-99/content?variant=thumb"]',
      ),
    ).toBeTruthy();
  });
});
