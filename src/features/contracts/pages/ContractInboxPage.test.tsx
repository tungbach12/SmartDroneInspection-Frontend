import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Link, MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import ContractInboxPage from './ContractInboxPage';
import { useAuthStore } from '@/features/auth/store/authStore';
import * as contractsHook from '../hooks/useContracts';

vi.mock('../hooks/useContracts');

function renderInbox(initialEntries = ['/manager/messages'], navigation?: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        {navigation}
        <ContractInboxPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ContractInboxPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      user: {
        id: 'mgr-1',
        email: 'manager@test.local',
        fullName: 'Test Manager',
        roles: ['MANAGER'],
      } as any,
      userId: 'mgr-1',
      userName: 'Test Manager',
      email: 'manager@test.local',
    });
  });

  it('filters conversations by search and unread tab, and sends a message', () => {
    const postMutate = vi.fn().mockResolvedValue({});
    const markReadMutate = vi.fn();

    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-1',
          ownerCustomerId: 'cust-1',
          assetId: 'asset-1',
          description: 'Bridge inspection A',
          requestedFrom: '2026-12-10',
          requestedUntil: '2026-12-10',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'OPEN',
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-11-14T01:00:00Z',
          currentQuote: null,
          occurrences: [],
          messages: [
            {
              id: 'msg-1',
              authorUserId: 'cust-1',
              authorName: 'Customer Alpha',
              authorRole: 'CUSTOMER',
              body: 'Can we schedule morning flight?',
              createdAt: '2026-11-14T02:00:00Z',
              readAt: null,
            },
          ],
        },
        {
          id: 'req-2',
          ownerCustomerId: 'cust-2',
          assetId: 'asset-2',
          description: 'Tower inspection B',
          requestedFrom: '2026-12-15',
          requestedUntil: '2026-12-15',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'QUOTED',
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-11-14T01:00:00Z',
          currentQuote: null,
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);

    vi.spyOn(contractsHook, 'usePostRequestMessage').mockReturnValue({
      mutateAsync: postMutate,
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useMarkMessagesRead').mockReturnValue({
      mutate: markReadMutate,
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useInspectionChatThreads').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'usePostInspectionMessage').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({}),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useMarkInspectionMessagesRead').mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'usePartnerChatThreads').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'usePostPartnerMessage').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({}),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useMarkPartnerMessagesRead').mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as any);

    renderInbox();

    const sidebarList = screen.getByRole('list');
    expect(within(sidebarList).getByText('Bridge inspection A')).toBeTruthy();
    expect(within(sidebarList).getByText('Tower inspection B')).toBeTruthy();
    expect(screen.getAllByText('Can we schedule morning flight?').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Unread/ }));
    expect(within(sidebarList).getByText('Bridge inspection A')).toBeTruthy();
    expect(within(sidebarList).queryByText('Tower inspection B')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.change(screen.getByPlaceholderText('Search...'), { target: { value: 'Tower' } });
    expect(within(sidebarList).queryByText('Bridge inspection A')).toBeNull();
    expect(within(sidebarList).getByText('Tower inspection B')).toBeTruthy();

    const input = screen.getByPlaceholderText('Type your message...');
    expect(screen.queryByText(/Enter to send/)).toBeNull();
    fireEvent.change(input, { target: { value: 'Confirmed for 08:00.' } });
    expect(screen.getByText('20/4000')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(postMutate).toHaveBeenCalledWith({ body: 'Confirmed for 08:00.', files: [] });
  });

  it('lets an Inspector switch between Customer and Manager channels and send a partner message', () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['INSPECTOR'],
      user: {
        id: 'insp-1',
        email: 'inspector@test.local',
        fullName: 'Le Inspector',
        roles: ['INSPECTOR'],
      } as any,
      userId: 'insp-1',
      userName: 'Le Inspector',
      email: 'inspector@test.local',
    });

    const postPartnerMutate = vi.fn().mockResolvedValue({});
    const markPartnerReadMutate = vi.fn();

    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'usePostRequestMessage').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useMarkMessagesRead').mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useInspectionChatThreads').mockReturnValue({
      data: [
        {
          inspectionId: 'insp-exec-1',
          assetId: 'asset-1',
          assetName: 'Can Tho Bridge',
          status: 'SCHEDULED',
          assignmentStatus: 'ACCEPTED',
          plannedStartAt: '2026-12-26T01:00:00Z',
          plannedEndAt: '2026-12-26T03:00:00Z',
          counterpartUserId: 'cust-1',
          counterpartName: 'Saigon Customer',
          counterpartRole: 'CUSTOMER',
          counterpartAvatarUrl: 'data:image/jpeg;base64,CUSTAVATAR',
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'usePostInspectionMessage').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useMarkInspectionMessagesRead').mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'usePartnerChatThreads').mockReturnValue({
      data: [
        {
          requestId: 'req-1',
          inspectorId: 'insp-1',
          managerId: 'mgr-1',
          ownerCustomerId: 'cust-1',
          customerName: 'Saigon Customer',
          assetId: 'asset-1',
          assetName: 'Can Tho Bridge',
          assetCode: 'CTB-01',
          requestDescription: 'Bridge thermal survey',
          requestStatus: 'ASSIGNED',
          counterpartUserId: 'mgr-1',
          counterpartName: 'Tran Manager',
          counterpartRole: 'MANAGER',
          counterpartAvatarUrl: 'data:image/jpeg;base64,MGRAVATAR',
          occurrenceCount: 1,
          nextPlannedStartAt: '2026-12-26T01:00:00Z',
          nextPlannedEndAt: '2026-12-26T03:00:00Z',
          messages: [
            {
              id: 'pm-1',
              requestId: 'req-1',
              inspectorId: 'insp-1',
              authorUserId: 'mgr-1',
              authorName: 'Tran Manager',
              authorRole: 'MANAGER',
              body: 'Please verify permit before takeoff.',
              readAt: null,
              createdAt: '2026-11-23T08:00:00Z',
              attachments: [],
            },
          ],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'usePostPartnerMessage').mockReturnValue({
      mutateAsync: postPartnerMutate,
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useMarkPartnerMessagesRead').mockReturnValue({
      mutate: markPartnerReadMutate,
      isPending: false,
    } as any);

    renderInbox(['/operations/messages']);

    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
    expect(screen.queryByRole('heading', { level: 1, name: 'Messages' })).toBeNull();
    expect(screen.getAllByText(/Scheduled/).length).toBeGreaterThan(0);
    const customerAvatars = document.querySelectorAll('img[src="data:image/jpeg;base64,CUSTAVATAR"]');
    expect(customerAvatars.length).toBe(2);

    expect(screen.getAllByText('Saigon Customer').length).toBeGreaterThan(0);
    const managerTab = screen.getByRole('button', { name: /Manager/ });
    fireEvent.click(managerTab);

    const managerAvatars = document.querySelectorAll('img[src="data:image/jpeg;base64,MGRAVATAR"]');
    expect(managerAvatars.length).toBe(3);
    expect(screen.getAllByText('Tran Manager').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Please verify permit before takeoff.').length).toBeGreaterThan(0);

    const input = screen.getByPlaceholderText('Type your message...');
    fireEvent.change(input, { target: { value: 'Permit verified and ready.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(postPartnerMutate).toHaveBeenCalledWith({
      body: 'Permit verified and ready.',
      files: [],
    });
  });

  it.each([
    { role: 'CUSTOMER', route: '/client/messages', userId: 'cust-1' },
    { role: 'MANAGER', route: '/manager/messages', userId: 'mgr-1' },
  ] as const)('renders both Order Chat avatars for the $role counterpart', ({ role, route, userId }) => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: [role],
      user: {
        id: userId,
        roles: [role],
      } as any,
      userId,
    });

    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-cust-1',
          ownerCustomerId: 'cust-1',
          ownerCustomerName: 'Saigon Customer',
          ownerCustomerAvatarUrl: 'data:image/jpeg;base64,CUSTOMERAVATAR',
          assetId: 'asset-1',
          description: 'Solar farm survey',
          requestedFrom: '2026-12-10',
          requestedUntil: '2026-12-10',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'OPEN',
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-11-14T01:00:00Z',
          currentQuote: null,
          serviceManager: {
            id: 'mgr-1',
            fullName: 'Primary Manager',
            email: 'manager@smartdrone.local',
            phoneNumber: '0909123456',
            avatarUrl: 'data:image/jpeg;base64,SVCMGRAVATAR',
          },
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'usePostRequestMessage').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useMarkMessagesRead').mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useInspectionChatThreads').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'usePartnerChatThreads').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);

    renderInbox([route]);

    const counterpartAvatar = role === 'CUSTOMER' ? 'SVCMGRAVATAR' : 'CUSTOMERAVATAR';
    expect(
      document.querySelectorAll(`img[src="data:image/jpeg;base64,${counterpartAvatar}"]`),
    ).toHaveLength(2);
    if (role === 'CUSTOMER') {
      expect(screen.getByText('manager@smartdrone.local · 0909123456')).toBeTruthy();
    }
  });

  it('groups multiple inspections per counterpart into one chat and lets user switch attached context', async () => {
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      matches: query.includes('max-width'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['INSPECTOR'],
      user: {
        id: 'insp-1',
        email: 'inspector@test.local',
        fullName: 'Le Inspector',
        roles: ['INSPECTOR'],
      } as any,
      userId: 'insp-1',
      userName: 'Le Inspector',
      email: 'inspector@test.local',
    });

    const postInsp1 = vi.fn().mockResolvedValue({});
    const postInsp2 = vi.fn().mockResolvedValue({});
    const markInspectionRead = vi.fn();

    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'usePostRequestMessage').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useMarkMessagesRead').mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useInspectionChatThreads').mockReturnValue({
      data: [
        {
          inspectionId: 'insp-exec-1',
          assetId: 'asset-1',
          assetName: 'Can Tho Bridge',
          status: 'SCHEDULED',
          assignmentStatus: 'ACCEPTED',
          plannedStartAt: '2026-12-26T01:00:00Z',
          plannedEndAt: '2026-12-26T03:00:00Z',
          counterpartUserId: 'cust-1',
          counterpartName: 'Saigon Customer',
          counterpartRole: 'CUSTOMER',
          counterpartAvatarUrl: null,
          messages: [
            {
              id: 'm-1',
              inspectionId: 'insp-exec-1',
              authorUserId: 'cust-1',
              authorName: 'Saigon Customer',
              authorRole: 'CUSTOMER',
              body: 'Bridge gate opens at 07:00.',
              readAt: null,
              createdAt: '2026-11-23T07:00:00Z',
              attachments: [],
            },
          ],
        },
        {
          inspectionId: 'insp-exec-2',
          assetId: 'asset-2',
          assetName: 'Bitexco Tower',
          status: 'UNDER_REVIEW',
          assignmentStatus: 'ACCEPTED',
          plannedStartAt: '2026-12-27T01:00:00Z',
          plannedEndAt: '2026-12-27T03:00:00Z',
          counterpartUserId: 'cust-1',
          counterpartName: 'Saigon Customer',
          counterpartRole: 'CUSTOMER',
          counterpartAvatarUrl: null,
          messages: [
            {
              id: 'm-2',
              inspectionId: 'insp-exec-2',
              authorUserId: 'cust-1',
              authorName: 'Saigon Customer',
              authorRole: 'CUSTOMER',
              body: 'Tower roof access confirmed.',
              readAt: null,
              createdAt: '2026-11-23T08:00:00Z',
              attachments: [],
            },
          ],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'usePostInspectionMessage').mockImplementation((inspectionId: string) => ({
      mutateAsync: inspectionId === 'insp-exec-2' ? postInsp2 : postInsp1,
      isPending: false,
    }) as any);
    vi.spyOn(contractsHook, 'useMarkInspectionMessagesRead').mockReturnValue({
      mutate: markInspectionRead,
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'usePartnerChatThreads').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'usePostPartnerMessage').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useMarkPartnerMessagesRead').mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as any);

    renderInbox(['/operations/messages']);

    expect(screen.getAllByRole('button', { name: /Saigon Customer/ }).length).toBe(1);
    expect(markInspectionRead).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Saigon Customer/ }));
    expect(markInspectionRead).toHaveBeenCalledTimes(2);
    expect(markInspectionRead).toHaveBeenCalledWith('insp-exec-1');
    expect(markInspectionRead).toHaveBeenCalledWith('insp-exec-2');
    expect(screen.getByText(/2 inspections/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Open inspection/i })).toBeNull();
    expect(screen.getByRole('link', { name: /Can Tho Bridge/ }).getAttribute('href')).toBe(
      '/operations/inspections/insp-exec-1',
    );
    expect(screen.getByRole('link', { name: /Bitexco Tower/ }).getAttribute('href')).toBe(
      '/operations/inspections/insp-exec-2',
    );
    expect(screen.getByText('Bridge gate opens at 07:00.')).toBeTruthy();
    expect(screen.getAllByText('Tower roof access confirmed.').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Select attached context' }));
    const bitexcoMenuItem = await screen.findByRole('menuitem', { name: /Bitexco Tower/ });
    fireEvent.click(bitexcoMenuItem);
    expect(markInspectionRead).toHaveBeenCalledTimes(2);

    fireEvent.change(screen.getByPlaceholderText('Type your message...'), {
      target: { value: 'Arriving at Bitexco at 08:00.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(postInsp2).toHaveBeenCalledWith({
      body: 'Arriving at Bitexco at 08:00.',
      files: [],
    });
    expect(postInsp1).not.toHaveBeenCalled();
  });

  it('renders urgent Need help messages as a highlighted escalation card and sidebar badge', () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      user: {
        id: 'mgr-1',
        email: 'manager@test.local',
        fullName: 'Test Manager',
        roles: ['MANAGER'],
      } as any,
      userId: 'mgr-1',
      userName: 'Test Manager',
      email: 'manager@test.local',
    });

    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useInspectionChatThreads').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'usePartnerChatThreads').mockReturnValue({
      data: [
        {
          requestId: 'req-help-1',
          inspectorId: 'insp-1',
          managerId: 'mgr-1',
          ownerCustomerId: 'cust-1',
          customerName: 'Saigon Customer',
          assetId: 'asset-1',
          assetName: 'Binh Duong Solar Farm',
          assetCode: 'BDS-01',
          requestDescription: 'Panel thermal check',
          requestStatus: 'ASSIGNED',
          counterpartUserId: 'insp-1',
          counterpartName: 'Pham Van Bay',
          counterpartRole: 'INSPECTOR',
          counterpartAvatarUrl: null,
          occurrenceCount: 1,
          nextPlannedStartAt: '2026-12-21T01:00:00Z',
          nextPlannedEndAt: '2026-12-21T03:00:00Z',
          messages: [
            {
              id: 'pm-urgent-1',
              requestId: 'req-help-1',
              inspectorId: 'insp-1',
              authorUserId: 'insp-1',
              authorName: 'Pham Van Bay',
              authorRole: 'INSPECTOR',
              body: '[Need help · URGENT] Binh Duong Solar Farm (Dec 21, 2026, 8:00 AM)\nUnable to obtain flight permit today.',
              readAt: null,
              createdAt: '2026-11-29T10:00:00Z',
              attachments: [],
            },
            {
              id: 'pm-priority-reason-2',
              requestId: 'req-help-1',
              inspectorId: 'insp-1',
              authorUserId: 'insp-1',
              authorName: 'Pham Van Bay',
              authorRole: 'INSPECTOR',
              body: '[Need help · PRIORITY · Drone / equipment issue] Binh Duong Solar Farm\nGimbal calibration failed on site.',
              readAt: null,
              createdAt: '2026-11-29T10:05:00Z',
              attachments: [],
            },
          ],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'usePostPartnerMessage').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useMarkPartnerMessagesRead').mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as any);

    renderInbox(['/manager/messages'], <>
      <Link to="/manager/messages?partnerRequestId=req-help-1&inspectorId=insp-1">Open partner notification</Link>
      <Link to="/manager/messages?partnerRequestId=req-help-1&inspectorId=other-inspector">Open unavailable notification</Link>
    </>);
    fireEvent.click(screen.getByRole('button', { name: 'Customer' }));
    fireEvent.click(screen.getByRole('link', { name: 'Open partner notification' }));

    expect(screen.getByText('Priority')).toBeTruthy();
    expect(screen.getByText('URGENT · Need help')).toBeTruthy();
    expect(screen.getByText('PRIORITY · Need help')).toBeTruthy();
    expect(screen.getByText('Drone / equipment issue')).toBeTruthy();
    expect(screen.getByText('Binh Duong Solar Farm (Dec 21, 2026, 8:00 AM)')).toBeTruthy();
    expect(screen.getByText('Unable to obtain flight permit today.')).toBeTruthy();
    expect(screen.getAllByText('Gimbal calibration failed on site.').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('link', { name: 'Open unavailable notification' }));
    expect(screen.queryByText('URGENT · Need help')).toBeNull();
    expect(screen.getByText('Select a conversation to view messages.')).toBeTruthy();
  });
});
