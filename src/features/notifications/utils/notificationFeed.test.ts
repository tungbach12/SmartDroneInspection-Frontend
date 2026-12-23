import { describe, expect, it } from 'vitest';
import {
  buildUnifiedNotificationEntries,
  resolveLocalizedNotificationText,
  resolveNotificationCategory,
  sanitizeNotificationDisplayText,
} from './notificationFeed';

describe('notificationFeed', () => {
  it('labels the inspector share separately from the customer refund', () => {
    const [entry] = buildUnifiedNotificationEntries(
      [{
        id: 'impact',
        eventType: 'REFUND_COMPLETED',
        title: 'Đã hoàn tiền',
        body: '9,350,000 VND',
        refundContext: { customer: 'QA CUSTOMER', project: 'MF4 10-Refunded' },
        channel: 'IN_APP',
        status: 'READ',
        read: true,
        readAt: null,
        createdAt: '2026-12-23T10:00:00Z',
        targetPath: null,
      }],
      undefined, 'operations', ['INSPECTOR'], false, 'vi',
    );
    expect(entry?.body).toBe('QA CUSTOMER · Điều chỉnh chi trả · 9.350.000 đ');
  });

  it('distinguishes refunds with equal amounts and keeps the original decision note', () => {
    const entries = buildUnifiedNotificationEntries(
      ['MF4 07-Paid', 'MF4 10-Refunded'].map((project, index) => ({
        id: String(index),
        eventType: 'REFUND_SUBMITTED',
        title: 'Yêu cầu hoàn tiền mới',
        body: '11,000,000 VND Ghi chú',
        refundContext: { customer: 'QA CUSTOMER', project },
        channel: 'IN_APP',
        status: 'READ',
        read: true,
        readAt: null,
        createdAt: '2026-12-23T10:00:00Z',
        targetPath: null,
      })),
      undefined, 'manager', ['MANAGER'], false, 'vi',
    );
    expect(entries.map(entry => entry.title)).toEqual([
      'Yêu cầu hoàn tiền mới · MF4 07-Paid',
      'Yêu cầu hoàn tiền mới · MF4 10-Refunded',
    ]);
    expect(entries[0]?.body).toBe('QA CUSTOMER · 11.000.000 đ Ghi chú');
  });

  it('selects Vietnamese or English segment when bilingual delimiter is present', () => {
    const raw = 'Có báo giá mới | New quotation available';
    expect(resolveLocalizedNotificationText(raw, 'vi')).toBe('Có báo giá mới');
    expect(resolveLocalizedNotificationText(raw, 'en')).toBe('New quotation available');
    expect(resolveLocalizedNotificationText('Inspection Assigned', 'vi')).toBe('Inspection Assigned');
  });

  it('categorizes security, expiry, refund, video, and contract events accurately', () => {
    expect(resolveNotificationCategory('SECURITY_PASSWORD_CHANGED')).toBe('warning');
    expect(resolveNotificationCategory('DRONE_REGISTRATION_EXPIRED')).toBe('warning');
    expect(resolveNotificationCategory('INSPECTION_CANCELLED')).toBe('warning');
    expect(resolveNotificationCategory('REFUND_INITIATED')).toBe('payment');
    expect(resolveNotificationCategory('PAYOUT_SETTLED')).toBe('payment');
    expect(resolveNotificationCategory('RECEIVABLE_RECOVERY_RECORDED')).toBe('payment');
    expect(resolveNotificationCategory('VIDEO_PROCESSING_READY')).toBe('mission');
    expect(resolveNotificationCategory('SIGNED_CONTRACT_UPLOADED')).toBe('mission');
    expect(resolveNotificationCategory('CONTRACT_DEPOSIT_SETTLED')).toBe('payment');
  });

  it.each([
    ['client', 'CUSTOMER', ['/client/messages?inspectionId=insp-1', '/client/messages?requestId=req-1']],
    ['manager', 'MANAGER', ['/manager/messages?partnerRequestId=req-2&inspectorId=user-9', '/manager/messages?requestId=req-1']],
    ['operations', 'INSPECTOR', ['/operations/messages?partnerRequestId=req-2&inspectorId=user-9', '/operations/messages?inspectionId=insp-1']],
    ['admin', 'ADMIN', []],
    ['client', 'MANAGER', []],
  ] as const)('shows only chat notifications permitted in the %s portal for %s', (portal, role, routes) => {
    const entries = buildUnifiedNotificationEntries(
      [],
      [
        {
          channel: 'requests',
          requestId: 'req-1',
          requestDescription: 'Tower request',
          unreadCount: 1,
          latestMessageBody: 'Quote ready',
          latestMessageAuthor: 'Manager',
          latestMessageTime: '2026-11-25T08:00:00Z',
        },
        {
          channel: 'inspections',
          requestId: 'insp-1',
          inspectionId: 'insp-1',
          requestDescription: 'Bridge A',
          unreadCount: 2,
          latestMessageBody: 'Flight started',
          latestMessageAuthor: 'Inspector',
          latestMessageTime: '2026-11-25T08:05:00Z',
        },
        {
          channel: 'partners',
          requestId: 'req-2',
          inspectorId: 'user-9',
          requestDescription: 'Partner dispatch',
          unreadCount: 1,
          latestMessageBody: 'Please bring thermal lens',
          latestMessageAuthor: 'Manager',
          latestMessageTime: '2026-11-25T08:10:00Z',
        },
      ],
      portal,
      [role],
      false,
      'vi',
    );

    expect(entries.map((entry) => entry.safeRoute)).toEqual(routes);
  });

  it('strips raw UUIDs, short inspection hashes, and formats raw VND amounts on persisted notifications', () => {
    expect(
      sanitizeNotificationDisplayText('#9F568646 has been reassigned to another inspector.', 'en'),
    ).toBe('This inspection has been reassigned to another inspector.');
    expect(
      sanitizeNotificationDisplayText('You have been assigned to inspection #9F568646.', 'en'),
    ).toBe('You have been assigned to this inspection.');
    expect(
      sanitizeNotificationDisplayText('Nhà Văn hóa (#9F568646) has been rescheduled.', 'en'),
    ).toBe('Nhà Văn hóa has been rescheduled.');
    expect(
      sanitizeNotificationDisplayText(
        'Report version 1 for inspection fd8039ee-9901-4e08-9e27-3052b4e27230 was submitted.',
        'en',
      ),
    ).toBe('Report version 1 for this inspection was submitted.');
    expect(
      sanitizeNotificationDisplayText(
        'Manager rated your inspection performance 5/5 stars (inspection fd8039ee-9901-4e08-9e27-3052b4e27230).',
        'en',
      ),
    ).toBe('Manager rated your inspection performance 5/5 stars.');
    expect(
      sanitizeNotificationDisplayText(
        'Contract "Bridge" recorded a 1500000 VND deposit.',
        'en',
      ),
    ).toBe('Contract "Bridge" recorded a 1,500,000 VND deposit.');
    expect(
      sanitizeNotificationDisplayText(
        'The field flight session for "Nhiệm vụ kiểm định D5403ED5" has finished.',
        'en',
      ),
    ).toBe('The field flight session for "this inspection" has finished.');
    expect(
      sanitizeNotificationDisplayText(
        'inspection fd8039ee-9901-4e08-9e27-3052b4e27230 has been reassigned.',
        'en',
      ),
    ).toBe('This inspection has been reassigned.');
    expect(
      sanitizeNotificationDisplayText(
        'Assignment for inspection fd8039ee-9901-4e08-9e27-3052b4e27230 was automatically cancelled because it was not accepted within 1 hour.',
        'vi',
      ),
    ).toBe('Phân công cho đợt kiểm tra này đã tự động hủy do không xác nhận trong vòng 1 giờ.');
    expect(
      sanitizeNotificationDisplayText('Inspection Assigned', 'vi'),
    ).toBe('Đã phân công kiểm tra');
    expect(
      sanitizeNotificationDisplayText(
        'You have been assigned to inspect Building Alpha.',
        'vi',
      ),
    ).toBe('Bạn vừa được phân công kiểm tra Building Alpha.');
    expect(
      sanitizeNotificationDisplayText(
        'You have been assigned to inspection Building Beta.',
        'vi',
      ),
    ).toBe('Bạn vừa được phân công kiểm tra Building Beta.');
    expect(
      sanitizeNotificationDisplayText('Inspector đã xác nhận nhiệm vụ bay', 'vi'),
    ).toBe('Kiểm định viên đã xác nhận nhiệm vụ bay');
    expect(
      sanitizeNotificationDisplayText(
        'Inspector Alpha · Tower (Flight permit / airspace): Delayed',
        'vi',
      ),
    ).toBe('Inspector Alpha · Tower (Giấy phép bay / vùng trời): Delayed');
    expect(
      sanitizeNotificationDisplayText(
        'MALL-B · Monthly inspection cho ngày 2027-01-15 đang chờ Quản lý tiếp nhận.',
        'vi',
      ),
    ).toBe('MALL-B · Kiểm tra hàng tháng cho ngày 2027-01-15 đang chờ Quản lý tiếp nhận.');
    expect(
      sanitizeNotificationDisplayText(
        '2 buildings · Every 3-month inspection cho ngày 2027-02-01 đang chờ Quản lý tiếp nhận.',
        'vi',
      ),
    ).toBe('2 công trình · Kiểm tra mỗi 3 tháng cho ngày 2027-02-01 đang chờ Quản lý tiếp nhận.');
  });
});
