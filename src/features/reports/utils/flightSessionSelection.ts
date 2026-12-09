export interface FlightReportSummaryCandidate {
  fieldSessionId?: string | null | undefined;
  telemetrySource?: string | null | undefined;
  hasFlightReport?: boolean | undefined;
}

export interface FlightSessionSummaryCandidate {
  id: string;
  status: string;
  telemetrySource?: string | null | undefined;
  hasFlightReport?: boolean | undefined;
  flights?: readonly FlightReportSummaryCandidate[] | undefined;
}

/** Returns true when a flight record carries recorded telemetry or a manual flight summary. */
export function hasFlightTelemetry(
  flight: Pick<FlightReportSummaryCandidate, 'hasFlightReport' | 'telemetrySource'>,
): boolean {
  return Boolean(
    flight.hasFlightReport || (flight.telemetrySource && flight.telemetrySource !== 'NONE'),
  );
}

/** Selects the best field session for viewing flight reports, preferring sessions with recorded data. */
export function resolvePreferredFlightSessionId(
  sessions: readonly FlightSessionSummaryCandidate[] | null | undefined,
  flights?: readonly FlightReportSummaryCandidate[] | null | undefined,
): string | null {
  if (!sessions || sessions.length === 0) return null;

  const hasRecordedReport = (session: FlightSessionSummaryCandidate) =>
    Boolean(session.hasFlightReport) ||
    Boolean(session.telemetrySource && session.telemetrySource !== 'NONE') ||
    Boolean(session.flights?.some(hasFlightTelemetry)) ||
    Boolean(
      flights?.some((flight) => flight.fieldSessionId === session.id && hasFlightTelemetry(flight)),
    );

  for (let i = sessions.length - 1; i >= 0; i -= 1) {
    const candidate = sessions[i];
    if (candidate && hasRecordedReport(candidate)) return candidate.id;
  }

  for (let i = sessions.length - 1; i >= 0; i -= 1) {
    const candidate = sessions[i];
    if (
      candidate &&
      (candidate.status === 'FIELD_COMPLETED' || candidate.status === 'ABORTED') &&
      candidate.telemetrySource !== 'NONE'
    ) {
      return candidate.id;
    }
  }

  return sessions[sessions.length - 1]?.id ?? null;
}
