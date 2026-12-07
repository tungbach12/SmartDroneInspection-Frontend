export const REPORT_REVISION_STEPS = ['report', 'findings', 'evidence'] as const;

export type ReportRevisionStep = (typeof REPORT_REVISION_STEPS)[number];

export const REPORT_REVISION_LABELS: Record<ReportRevisionStep, string> = {
  report: 'Review & Submit',
  findings: 'Defect Findings',
  evidence: 'Field Evidence',
};

// Keep the destination in a readable first line so the existing reason and
// notification still make sense to clients that display the text as-is.
function revisionPrefix(step: ReportRevisionStep) {
  return `[${REPORT_REVISION_LABELS[step]}]\n`;
}

export function reportReturnReasonLimit(step: ReportRevisionStep) {
  return 2000 - revisionPrefix(step).length;
}

export function formatReportReturnReason(step: ReportRevisionStep, reason: string) {
  return revisionPrefix(step) + reason.trim();
}

export function parseReportReturnReason(value: string | null | undefined) {
  const reason = value ?? '';
  const step = REPORT_REVISION_STEPS.find((item) => reason.startsWith(revisionPrefix(item)));
  return step
    ? { step, reason: reason.slice(revisionPrefix(step).length) }
    : { step: undefined, reason };
}
