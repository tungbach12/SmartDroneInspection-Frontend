import type { ReactNode } from 'react';
import type { AlertColor } from '@mui/material/Alert';

function makeAlertStrokeSvg(children: ReactNode): ReactNode {
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** Crisp thin-stroke alert icons rendered inside the 24x24 inset soft badge. */
export const ALERT_ICON_MAPPING: Record<AlertColor, ReactNode> = {
  info: makeAlertStrokeSvg(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </>,
  ),
  warning: makeAlertStrokeSvg(
    <>
      <path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </>,
  ),
  error: makeAlertStrokeSvg(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15 9-6 6" />
      <path d="m9 9 6 6" />
    </>,
  ),
  success: makeAlertStrokeSvg(<path d="M20 6 9 17l-5-5" />),
};
