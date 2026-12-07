import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ServiceRequest, ServiceRequestQuote } from '../api/contractApi';
import { QuoteTermsSummary } from './QuoteTermsSummary';

vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({ t: (key: string) => key, locale: 'en' }),
}));

function recurringRequest(): ServiceRequest {
  return {
    id: 'req-1',
    ownerCustomerId: 'customer-1',
    assetId: 'asset-1',
    description: 'Bridge survey',
    requestedFrom: '2027-02-01',
    requestedUntil: '2027-04-01',
    timezone: 'UTC',
    windowStart: '08:00',
    windowEnd: '17:00',
    requestType: 'RECURRING',
    recurrenceUnit: 'MONTH',
    recurrenceInterval: 1,
    occurrenceCount: null,
    recurrenceEndDate: '2027-04-01',
    status: 'QUOTED',
    acceptedQuoteId: null,
    acceptedAt: null,
    acceptedByUserId: null,
    acceptedTermsSnapshot: null,
    contractFileName: null,
    contractContentType: null,
    contractSizeBytes: null,
    contractUploadedAt: null,
    createdAt: '2026-12-01T00:00:00Z',
    currentQuote: null,
    assignedManagerId: 'manager-1',
    occurrences: [],
    messages: [],
    sourceInspectionId: null,
  } as unknown as ServiceRequest;
}

function laterQuote(): ServiceRequestQuote {
  return {
    id: 'quote-1',
    scopeSnapshot: 'Bridge scope',
    firstOccurrenceStartAt: '2027-03-01T08:00:00Z',
    firstOccurrenceEndAt: '2027-03-01T10:00:00Z',
    pricePerOccurrenceVnd: 11000000,
    pricePerOccurrenceUsd: null,
    requiredDroneFeatureCodes: [],
    issuedByUserId: 'manager-1',
    rowVersion: 1,
  } as unknown as ServiceRequestQuote;
}

describe('QuoteTermsSummary', () => {
  it('recounts an end-date recurring quote from the proposed first date', () => {
    render(<QuoteTermsSummary request={recurringRequest()} quote={laterQuote()} />);

    expect(screen.getByText(/2 occurrences/)).toBeTruthy();
  });

  it('renders itemized checkpoint line items and multi-building contract multiplier', () => {
    const req = {
      ...recurringRequest(),
      requestType: 'ONE_TIME',
      occurrenceCount: 1,
      requestAssets: [
        { assetId: 'b1', assetName: 'Block A', assetCode: 'BLD-A' },
        { assetId: 'b2', assetName: 'Block B', assetCode: 'BLD-B' },
        { assetId: 'b3', assetName: 'Block C', assetCode: 'BLD-C' },
      ],
    } as unknown as ServiceRequest;
    const quote = {
      ...laterQuote(),
      pricePerOccurrenceVnd: 2800000,
      lineItems: [
        { id: 'li-1', itemLabel: 'Roof scan', unitPriceVnd: 1200000, quantity: 1, lineTotalVnd: 1200000 },
        { id: 'li-2', itemLabel: 'Facade sweep', unitPriceVnd: 800000, quantity: 2, lineTotalVnd: 1600000 },
      ],
    } as unknown as ServiceRequestQuote;

    render(<QuoteTermsSummary request={req} quote={quote} />);

    expect(screen.getByText(/3 bldg/)).toBeTruthy();
    expect(screen.getByText(/8,400,000 VND/)).toBeTruthy();
    expect(screen.getByText(/Roof scan/)).toBeTruthy();
    expect(screen.getByText(/Facade sweep ×2/)).toBeTruthy();
  });
});
