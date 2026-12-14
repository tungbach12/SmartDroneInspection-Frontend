import { describe, expect, it } from 'vitest';
import { isFlightPermitParsedComplete, parseFlightPermitText } from './flightPermitOcr';

describe('parseFlightPermitText', () => {
  it('parses Vietnamese Decree 288 Mau 11 permits including PDF spacing artifacts', () => {
    const sampleText = `
BỘ TỔNG THAM MƯU
CỤC TÁC CHIẾN
Số: 184/TC -QC
Hà Nội, ngày 14 tháng 12 năm 2026
Căn cứ Nghị định số 288/2025/NĐ - CP ngày 05 tháng 11 năm 2025 của Chính phủ;
Cục Tác chiến –   Bộ Tổng Tham mưu có ý kiến như sau:
c) Thời gian bay: 30 ngày, từ 00:00 ngày 15/12/2026 đến 23:59 ngày 14/01/2027 (khung giờ tác nghiệp chính: 08:00 – 10:00 ngày 16/12/2026).
    `;

    const parsed = parseFlightPermitText(sampleText);

    expect(parsed).toEqual({
      permitNumber: '184/TC-QC',
      issuingAuthority: 'Cục Tác chiến - Bộ Tổng Tham mưu',
      validFrom: '2026-12-15T00:00',
      validTo: '2027-01-14T23:59',
    });
    expect(isFlightPermitParsedComplete(parsed)).toBe(true);
  });

  it('parses GP-TC-2026 numbers and date-only Vietnamese validity ranges', () => {
    const sampleText = `
Số giấy phép: 245/GP-TC-2026
Cơ quan cấp phép: Cục Tác chiến – Bộ Tổng Tham mưu
Thời gian bay: từ ngày 15/12/2026 đến ngày 14/01/2027
    `;

    const parsed = parseFlightPermitText(sampleText);

    expect(parsed).toEqual({
      permitNumber: '245/GP-TC-2026',
      issuingAuthority: 'Cục Tác chiến - Bộ Tổng Tham mưu',
      validFrom: '2026-12-15T00:00',
      validTo: '2027-01-14T23:59',
    });
  });

  it('does not confuse Decree 288/2025 legal citation with permit number', () => {
    const legalOnly = 'Căn cứ Nghị định số 288/2025/NĐ-CP ngày 05 tháng 11 năm 2025 của Chính phủ.';
    const parsed = parseFlightPermitText(legalOnly);
    expect(parsed.permitNumber).toBeNull();
  });
});
