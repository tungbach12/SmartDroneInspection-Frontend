import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServiceRequest, ServiceRequestQuote } from '../api/contractApi';
import { QuoteTermsSummary } from './QuoteTermsSummary';

afterEach(() => cleanup());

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

  it('renders expandable per-asset breakdown with dimension units and allocated shared fees', () => {
    const req = {
      ...recurringRequest(),
      requestType: 'RECURRING',
      occurrenceCount: 2,
      requestAssets: [
        {
          assetId: 'b1',
          assetName: 'Main Terminal',
          assetCode: 'TERM-A',
          footprintAreaSquareMeters: 500,
          structureHeightMeters: 18,
        },
        {
          assetId: 'b2',
          assetName: 'Cargo Hangar',
          assetCode: 'HGR-B',
          footprintAreaSquareMeters: 300,
          structureHeightMeters: 12,
        },
      ],
    } as unknown as ServiceRequest;
    const quote = {
      ...laterQuote(),
      pricePerOccurrenceVnd: 1650000,
      cycleTotalVnd: 3300000,
      perAssetPricing: true,
      assetBreakdowns: [
        {
          assetId: 'b1',
          assetName: 'Main Terminal',
          assetCode: 'TERM-A',
          itemsSubtotalVnd: 2000000,
          sharedAllocatedVnd: 200000,
          totalVnd: 2200000,
          itemCount: 1,
        },
        {
          assetId: 'b2',
          assetName: 'Cargo Hangar',
          assetCode: 'HGR-B',
          itemsSubtotalVnd: 1000000,
          sharedAllocatedVnd: 100000,
          totalVnd: 1100000,
          itemCount: 1,
        },
      ],
      lineItems: [
        {
          id: 'li-1',
          assetId: 'b1',
          itemLabel: 'Roof thermal sweep',
          unitLabel: 'm²',
          unitPriceVnd: 4000,
          quantity: 500,
          lineTotalVnd: 2000000,
        },
        {
          id: 'li-2',
          assetId: 'b2',
          itemLabel: 'Steel truss check',
          unitLabel: 'm',
          unitPriceVnd: 100000,
          quantity: 10,
          lineTotalVnd: 1000000,
        },
        {
          id: 'li-shared',
          assetId: null,
          itemLabel: 'Mobilization fee',
          unitPriceVnd: 300000,
          quantity: 1,
          lineTotalVnd: 300000,
        },
      ],
    } as unknown as ServiceRequestQuote;

    render(<QuoteTermsSummary request={req} quote={quote} />);

    expect(screen.getByText('Cycle total (VND)')).toBeTruthy();
    expect(screen.getByText(/3,300,000 VND/)).toBeTruthy();
    expect(screen.getByText(/6,600,000 VND/)).toBeTruthy();
    expect(screen.getByText('TERM-A · Main Terminal')).toBeTruthy();
    expect(screen.getByText('HGR-B · Cargo Hangar')).toBeTruthy();
    expect(screen.getByText(/2,200,000 VND/)).toBeTruthy();
    expect(screen.getByText(/1,100,000 VND/)).toBeTruthy();

    // Expand Building 1 to reveal its dimension-unit item and allocated shared fee
    fireEvent.click(screen.getByRole('button', { name: /TERM-A · Main Terminal/i }));
    expect(screen.getByText(/Roof thermal sweep \(500 m²\)/)).toBeTruthy();
    expect(screen.getByText('Allocated shared contract fee')).toBeTruthy();
  });
});
