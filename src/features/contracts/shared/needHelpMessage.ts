export type HelpUrgency = 'NORMAL' | 'HIGH' | 'URGENT';

export type HelpReasonId =
  | 'PERMIT'
  | 'EQUIPMENT'
  | 'WEATHER_SITE'
  | 'SCHEDULE_PERSONAL'
  | 'EVIDENCE_REPORT'
  | 'OTHER';

export interface HelpReasonOption {
  id: HelpReasonId;
  labelEn: string;
  labelVi: string;
}

export const HELP_REASON_OPTIONS: readonly HelpReasonOption[] = [
  { id: 'PERMIT', labelEn: 'Flight permit / airspace', labelVi: 'Giấy phép bay / vùng trời' },
  { id: 'EQUIPMENT', labelEn: 'Drone / equipment issue', labelVi: 'Sự cố Drone / thiết bị' },
  { id: 'WEATHER_SITE', labelEn: 'Weather / site access', labelVi: 'Thời tiết / tiếp cận hiện trường' },
  { id: 'SCHEDULE_PERSONAL', labelEn: 'Schedule / personal issue', labelVi: 'Lịch trình / cá nhân' },
  { id: 'EVIDENCE_REPORT', labelEn: 'Evidence / report issue', labelVi: 'Tư liệu / báo cáo' },
  { id: 'OTHER', labelEn: 'Other', labelVi: 'Khác' },
];

export function defaultHelpReasonForStatus(status?: string | null): HelpReasonId {
  switch (status) {
    case 'SCHEDULED':
      return 'PERMIT';
    case 'IN_PROGRESS':
      return 'EQUIPMENT';
    case 'FIELD_COMPLETED':
    case 'UNDER_REVIEW':
      return 'EVIDENCE_REPORT';
    default:
      return 'OTHER';
  }
}

export function getHelpReasonOption(reason: HelpReasonId): HelpReasonOption {
  return HELP_REASON_OPTIONS.find((item) => item.id === reason) ?? HELP_REASON_OPTIONS[5]!;
}

export function localizeHelpReasonLabel(label: string, locale: string): string {
  const normalized = label.trim().toLowerCase();
  const matched = HELP_REASON_OPTIONS.find(
    (item) =>
      item.labelEn.toLowerCase() === normalized || item.labelVi.toLowerCase() === normalized,
  );
  if (!matched) return label;
  return locale === 'vi' ? matched.labelVi : matched.labelEn;
}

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
    badgeBg: 'rgba(37, 99, 235, 0.08)',
    cardBg: 'rgba(37, 99, 235, 0.025)',
    border: 'rgba(37, 99, 235, 0.18)',
    chatLabelEn: 'Need help',
    chatLabelVi: 'Cần hỗ trợ',
  },
  {
    id: 'HIGH',
    label: 'High priority',
    tagEn: 'PRIORITY',
    tagVi: 'ƯU TIÊN',
    accent: '#B45309',
    badgeBg: 'rgba(180, 83, 9, 0.09)',
    cardBg: 'rgba(180, 83, 9, 0.03)',
    border: 'rgba(180, 83, 9, 0.2)',
    chatLabelEn: 'PRIORITY · Need help',
    chatLabelVi: 'ƯU TIÊN · Cần hỗ trợ',
  },
  {
    id: 'URGENT',
    label: 'Urgent',
    tagEn: 'URGENT',
    tagVi: 'KHẨN CẤP',
    accent: '#B91C1C',
    badgeBg: 'rgba(185, 28, 28, 0.09)',
    cardBg: 'rgba(185, 28, 28, 0.03)',
    border: 'rgba(185, 28, 28, 0.2)',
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
  reason?: HelpReasonId;
  assetLabel: string;
  schedulePart?: string;
  message: string;
  locale: string;
}): string {
  const option = getHelpUrgencyOption(params.urgency);
  const tag = params.locale === 'vi' ? option.tagVi : option.tagEn;
  const reasonOption = params.reason ? getHelpReasonOption(params.reason) : null;
  const reasonLabel = reasonOption
    ? params.locale === 'vi'
      ? reasonOption.labelVi
      : reasonOption.labelEn
    : null;
  const metaParts = [tag, reasonLabel].filter((part): part is string => Boolean(part));
  const metaSuffix = metaParts.length > 0 ? ` · ${metaParts.join(' · ')}` : '';
  const schedule = params.schedulePart ?? '';
  const prefix =
    params.locale === 'vi'
      ? `[Cần hỗ trợ${metaSuffix}] ${params.assetLabel}${schedule}`
      : `[Need help${metaSuffix}] ${params.assetLabel}${schedule}`;
  return `${prefix}\n${params.message.trim()}`;
}

export interface ParsedNeedHelpMessage {
  urgency: HelpUrgency;
  reasonLabel: string | null;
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

  let urgency: HelpUrgency = 'NORMAL';
  let reasonLabel: string | null = null;
  const metaTokens = (match[1] ?? '')
    .split(/[·|]/)
    .map((token) => token.trim())
    .filter(Boolean);

  for (const token of metaTokens) {
    const normalized = token.toUpperCase();
    if (normalized === 'URGENT' || normalized === 'KHẨN CẤP') {
      urgency = 'URGENT';
    } else if (
      normalized === 'PRIORITY' ||
      normalized === 'HIGH' ||
      normalized === 'HIGH PRIORITY' ||
      normalized === 'ƯU TIÊN' ||
      normalized === 'ƯU TIÊN CAO'
    ) {
      urgency = 'HIGH';
    } else if (!reasonLabel) {
      reasonLabel = token;
    }
  }
  return { urgency, reasonLabel, contextLabel, message };
}
