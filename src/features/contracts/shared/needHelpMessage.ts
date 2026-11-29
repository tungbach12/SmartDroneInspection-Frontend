export type HelpUrgency = 'NORMAL' | 'HIGH' | 'URGENT';

export interface HelpUrgencyOption {
  id: HelpUrgency;
  label: string;
  tagEn: string | null;
  tagVi: string | null;
  accent: string;
  badgeBg: string;
  cardBg: string;
  border: string;
  chatLabelEn: string;
  chatLabelVi: string;
}

export const HELP_URGENCY_OPTIONS: readonly HelpUrgencyOption[] = [
  {
    id: 'NORMAL',
    label: 'Normal',
    tagEn: null,
    tagVi: null,
    accent: '#2563EB',
    badgeBg: 'rgba(37, 99, 235, 0.12)',
    cardBg: 'rgba(37, 99, 235, 0.05)',
    border: 'rgba(37, 99, 235, 0.24)',
    chatLabelEn: 'Need help',
    chatLabelVi: 'Cần hỗ trợ',
  },
  {
    id: 'HIGH',
    label: 'High priority',
    tagEn: 'PRIORITY',
    tagVi: 'ƯU TIÊN',
    accent: '#D97706',
    badgeBg: 'rgba(217, 119, 6, 0.14)',
    cardBg: 'rgba(217, 119, 6, 0.06)',
    border: 'rgba(217, 119, 6, 0.28)',
    chatLabelEn: 'PRIORITY · Need help',
    chatLabelVi: 'ƯU TIÊN · Cần hỗ trợ',
  },
  {
    id: 'URGENT',
    label: 'Urgent',
    tagEn: 'URGENT',
    tagVi: 'KHẨN CẤP',
    accent: '#DC2626',
    badgeBg: 'rgba(220, 38, 38, 0.14)',
    cardBg: 'rgba(220, 38, 38, 0.05)',
    border: 'rgba(220, 38, 38, 0.28)',
    chatLabelEn: 'URGENT · Need help',
    chatLabelVi: 'KHẨN CẤP · Cần hỗ trợ',
  },
];

export function getHelpUrgencyOption(urgency: HelpUrgency): HelpUrgencyOption {
  return HELP_URGENCY_OPTIONS.find((item) => item.id === urgency) ?? HELP_URGENCY_OPTIONS[0]!;
}

/** Formats a structured escalation message for the private Manager <-> Inspector chat thread. */
export function formatNeedHelpMessage(params: {
  urgency: HelpUrgency;
  assetLabel: string;
  schedulePart?: string;
  message: string;
  locale: string;
}): string {
  const option = getHelpUrgencyOption(params.urgency);
  const tag = params.locale === 'vi' ? option.tagVi : option.tagEn;
  const tagPart = tag ? ` · ${tag}` : '';
  const schedule = params.schedulePart ?? '';
  const prefix =
    params.locale === 'vi'
      ? `[Cần hỗ trợ${tagPart}] ${params.assetLabel}${schedule}`
      : `[Need help${tagPart}] ${params.assetLabel}${schedule}`;
  return `${prefix}\n${params.message.trim()}`;
}

export interface ParsedNeedHelpMessage {
  urgency: HelpUrgency;
  contextLabel: string;
  message: string;
}

const NEED_HELP_MESSAGE_PATTERN =
  /^\[(?:Need help|Cần hỗ trợ)(?:\s*·\s*([^\]]+))?\]\s*(.+?)\r?\n([\s\S]+)$/i;

/** Parses structured `[Need help ...]` escalation messages sent from `NeedHelpManagerDialog`. */
export function parseNeedHelpMessage(body?: string | null): ParsedNeedHelpMessage | null {
  if (!body) return null;
  const match = NEED_HELP_MESSAGE_PATTERN.exec(body.trim());
  if (!match) return null;
  const contextLabel = match[2]?.trim() ?? '';
  const message = match[3]?.trim() ?? '';
  if (!contextLabel || !message) return null;

  const rawLevel = (match[1] ?? '').trim().toUpperCase();
  const urgency: HelpUrgency =
    rawLevel === 'URGENT' || rawLevel === 'KHẨN CẤP'
      ? 'URGENT'
      : rawLevel === 'PRIORITY' || rawLevel === 'HIGH' || rawLevel === 'ƯU TIÊN'
        ? 'HIGH'
        : 'NORMAL';
  return { urgency, contextLabel, message };
}
