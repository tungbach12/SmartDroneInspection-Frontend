import { describe, expect, it } from 'vitest';
import {
  resolveDisplayFlightNumbers,
  resolvePreferredFlightSessionId,
  type FlightReportSummaryCandidate,
} from './flightSessionSelection';

function makeFlight(
  overrides: Partial<FlightReportSummaryCandidate>,
): FlightReportSummaryCandidate {
  return {
    fieldSessionId: 'fs-1',
    telemetrySource: null,
    hasFlightReport: false,
    ...overrides,
  };
}

describe('resolvePreferredFlightSessionId', () => {
  it('returns null when sessions are missing or empty', () => {
    expect(resolvePreferredFlightSessionId(null)).toBeNull();
    expect(resolvePreferredFlightSessionId([])).toBeNull();
  });

  it('prefers the latest session with recorded flight telemetry even if a newer IN_PROGRESS session exists', () => {
    expect(
      resolvePreferredFlightSessionId([
        { id: 'fs-completed', status: 'FIELD_COMPLETED', telemetrySource: 'MANUAL_DECLARATION' },
        { id: 'fs-open', status: 'IN_PROGRESS', telemetrySource: null },
      ]),
    ).toBe('fs-completed');
  });

  it('matches recorded flights via the flat flights array', () => {
    expect(
      resolvePreferredFlightSessionId(
        [
          { id: 'fs-1', status: 'FIELD_COMPLETED' },
          { id: 'fs-2', status: 'IN_PROGRESS' },
        ],
        [
          makeFlight({
            fieldSessionId: 'fs-1',
            telemetrySource: 'IMPORTED_LOG_CSV',
            hasFlightReport: true,
          }),
          makeFlight({ fieldSessionId: 'fs-2', telemetrySource: null }),
        ],
      ),
    ).toBe('fs-1');
  });

  it('prefers a completed or aborted session over an active session without telemetry', () => {
    expect(
      resolvePreferredFlightSessionId([
        { id: 'fs-completed', status: 'FIELD_COMPLETED' },
        { id: 'fs-open', status: 'IN_PROGRESS' },
      ]),
    ).toBe('fs-completed');
  });

  it('falls back to the active session when no completed session exists', () => {
    expect(
      resolvePreferredFlightSessionId([{ id: 'fs-only-open', status: 'IN_PROGRESS' }]),
    ).toBe('fs-only-open');
  });
});

describe('resolveDisplayFlightNumbers', () => {
  it('preserves monotonically increasing flight numbers and removes cross-session resets', () => {
    const numbers = resolveDisplayFlightNumbers([
      { id: 'f1', flightNumber: 1 },
      { id: 'f3', flightNumber: 3 },
      { id: 'legacy-next-session', flightNumber: 1 },
      { id: 'f4', flightNumber: 4 },
      { id: 'f6', flightNumber: 6 },
    ]);

    expect(numbers.get('f1')).toBe(1);
    expect(numbers.get('f3')).toBe(3);
    expect(numbers.get('legacy-next-session')).toBe(4);
    expect(numbers.get('f4')).toBe(5);
    expect(numbers.get('f6')).toBe(6);
  });
});
