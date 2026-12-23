import { useState } from 'react';
import { Chip, Snackbar, Tooltip } from '@mui/material';
import ContentCopyOutlined from '@mui/icons-material/ContentCopyOutlined';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { invoiceCode } from './invoiceCode';

export function InvoiceCodeChip({ inspectionId }: { inspectionId: string }) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const code = invoiceCode(inspectionId);
  const [message, setMessage] = useState('');
  const label = vi ? 'Sao chép mã hóa đơn' : 'Copy invoice code';

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMessage(vi ? 'Đã sao chép mã hóa đơn' : 'Invoice code copied');
    } catch {
      setMessage(vi ? `Không thể sao chép. Mã hóa đơn là ${code}` : `Could not copy ${code}`);
    }
  }

  return (
    <>
      <Tooltip title={label}>
        <Chip size="small" variant="outlined" icon={<ContentCopyOutlined />}
          label={code} aria-label={`${label} ${code}`} onClick={copy}
          sx={{ borderRadius: '6px', fontFamily: 'monospace', fontWeight: 600 }} />
      </Tooltip>
      <Snackbar open={!!message} message={message} autoHideDuration={2600} onClose={() => setMessage('')} />
    </>
  );
}
