import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import { useSearchParams } from 'react-router-dom';
import { useInspectorImpacts } from '../../api/useInspectorImpacts';
import AttachFileRounded from '@mui/icons-material/AttachFileRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  IconButton,
  Button,
  Stack,
  Paper,
  Typography,
  TextField,
  MenuItem,
  Checkbox,
  FormControlLabel,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Drawer,
  Box,
  Divider,
  Chip,
  ButtonBase,
  Pagination,
  RadioGroup,
  Radio,
  DialogContent,
  DialogTitle,
  DialogActions,
} from '@mui/material';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { contractApi, contractQueryKeys, type ServiceRequest } from '../../api/contractApi';
import { api } from '@/shared/api/client';
const money = (n: number) => n.toLocaleString('vi-VN') + ' đ';
const time = (t?: string) =>
  t ? new Date(t).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—';
const labels: Record<string, string> = {
  SUBMITTED: 'Chờ xét duyệt',
  APPROVED: 'Đã duyệt, chờ chuyển',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
  COMPLETED: 'Đã hoàn tiền',
};
const categories: Record<string, string> = {
  CANCEL: 'Hủy dịch vụ',
  DELAY: 'Chậm tiến độ',
  QUALITY: 'Chất lượng báo cáo',
  CHARGE: 'Thu trùng hoặc sai số tiền',
  OTHER: 'Lý do khác',
};
const blocks: Record<string, string> = {
  DEPOSIT_NOT_CANCELLED: 'Chỉ xin hoàn cọc ngoại lệ sau khi hủy đơn',
  EXCEPTION_DISABLED: 'Chính sách không cho phép hoàn cọc ngoại lệ',
  RECONCILE: 'Cần đối soát khoản thu',
  ACTIVE_REQUEST: 'Đang xử lý hoàn tiền',
  LIMIT_REACHED: 'Đã hết hạn mức',
  EXPIRED: 'Đã quá hạn gửi',
  INVALID_AMOUNT: 'Số tiền không hợp lệ',
  INVALID_TRANSFER: 'Kiểm tra mã, chứng từ và thời điểm chuyển',
  DUPLICATE_TRANSFER: 'Mã chuyển đã được sử dụng',
  REASON_REQUIRED: 'Vui lòng giải thích quyết định',
  INVALID_ALLOCATION: 'Kiểm tra lại phân bổ',
  POLICY_IN_PAST: 'Chọn thời điểm hiệu lực trong tương lai',
};
function errorText(e: unknown) {
  const code = (e as { response?: { data?: { code?: string } } })?.response?.data?.code;
  return blocks[code ?? ''] ?? 'Không thể thực hiện. Kiểm tra thông tin và tải lại dữ liệu.';
}
async function get<T>(url: string) {
  return (await api.get<T>(url)).data;
}
function useSave(url: string) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (body: object) => (await api.post<string>(url, body)).data,
    onSuccess: () => {
      void cache.invalidateQueries();
    },
  });
}
function Attachment({
  onChange,
  required = false,
}: {
  onChange: (x: File | null) => void;
  required?: boolean;
}) {
  return (
    <label>
      {required ? 'Chứng từ chuyển tiền' : 'Chứng cứ (tùy chọn)'} · PDF, PNG, JPEG ≤ 5 MB
      <input
        style={{ display: 'block', maxWidth: '100%' }}
        type="file"
        required={required}
        accept="image/png,image/jpeg,application/pdf"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.setCustomValidity(f && f.size > 5242880 ? 'Tệp vượt quá 5 MB' : '');
          onChange(f ?? null);
        }}
      />
    </label>
  );
}
async function encode(f: File | null) {
  if (!f) return null;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () =>
      resolve({ filename: f.name, type: f.type, content: String(reader.result).split(',')[1] });
    reader.readAsDataURL(f);
  });
}
type Scope = {
  occurrenceId: string | null;
  reference: string;
  collected: number;
  returned: number;
  held: number;
  available: number;
  deadline: string;
  blocked: string | null;
  partial: boolean;
};

function scopeKey(s: Scope) {
  return s.occurrenceId ?? 'deposit';
}

function scopeLabel(s: Scope) {
  return [s.occurrenceId ? 'Chuyến bay kiểm định' : 'Đặt cọc', s.reference].filter(Boolean).join(' · ');
}

function RefundStatus({
  scope,
  review,
  multiple,
}: {
  scope: Scope;
  review: Review | undefined;
  multiple: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const rejected = review?.status === 'REJECTED';
  const pending = scope.blocked === 'ACTIVE_REQUEST';
  const prefix = multiple ? scopeLabel(scope) + ' · ' : '';
  return (
    <Stack spacing={0.5} sx={{ alignItems: 'flex-start', overflowWrap: 'anywhere' }}>
      {scope.returned > 0 && (
        <Typography
          variant="body2"
          color="success.main"
          sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}
        >
          <CheckCircleOutlineRounded fontSize="small" />
          {prefix}Đã hoàn {money(scope.returned)}
        </Typography>
      )}
      {pending && (
        <Typography
          variant="body2"
          color={review?.status === 'SUBMITTED' ? 'warning.main' : 'info.main'}
          sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}
        >
          <ScheduleRounded fontSize="small" />
          {prefix}
          {review?.status === 'SUBMITTED' ? 'Đang chờ duyệt' : 'Đang xử lý hoàn tiền'}
        </Typography>
      )}
      {rejected && !pending && (
        <>
          <Button
            size="small"
            color="error"
            startIcon={<InfoOutlined />}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {prefix}
            {expanded ? 'Ẩn lý do từ chối' : 'Xem lý do từ chối'}
          </Button>
          {expanded && (
            <Typography variant="body2">
              {review.decision_note || 'Chưa có ghi chú từ quản lý.'}
            </Typography>
          )}
        </>
      )}
      {scope.blocked && !pending && !(scope.returned && scope.blocked === 'LIMIT_REACHED') && (
        <Typography variant="body2" color="text.secondary">
          {prefix}
          {scope.blocked === 'EXPIRED'
            ? 'Đã hết thời hạn hoàn tiền'
            : (blocks[scope.blocked] ?? 'Khoản thu chưa đủ điều kiện hoàn tiền')}
        </Typography>
      )}
    </Stack>
  );
}

type RefundProps = { id: string; title?: string | undefined; paid?: string | undefined };
export function RequestRefund({ id, title, paid }: RefundProps) {
  const base = '/contracts/requests/' + id;
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (!sent) return;
    const timer = window.setTimeout(() => setSent(false), 2500);
    return () => window.clearTimeout(timer);
  }, [sent]);
  const scopes = useQuery({
    queryKey: ['refund-eligibility', id],
    queryFn: () => get<Scope[]>(base + '/refund-eligibility'),
    refetchInterval: 30000,
  });
  const items = scopes.data ?? [];
  const visible = items.filter((s) => items.length === 1 || s.blocked !== 'DEPOSIT_NOT_CANCELLED');
  const eligible = visible.filter((s) => !s.blocked);
  const first = useQuery({ queryKey: headKey, queryFn: fetchReviews });
  const current = first.data?.filter((v) => v.request_id === id) ?? [];
  if (!items.length)
    return scopes.isError ? <Alert severity="error">{errorText(scopes.error)}</Alert> : null;
  return (
    <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
      {sent && <Alert severity="success">Đã gửi yêu cầu hoàn tiền.</Alert>}
      {visible.map((s) => {
        const review = current.find((v) => (v.occurrence_id ?? null) === s.occurrenceId);
        return s.blocked || s.returned > 0 || review?.status === 'REJECTED' ? (
          <RefundStatus key={scopeKey(s)} scope={s} review={review} multiple={visible.length > 1} />
        ) : null;
      })}
      {eligible.length > 0 && (
        <Button
          startIcon={<UndoRounded />}
          disabled={sent && scopes.isFetching}
          sx={{ fontSize: 14, fontWeight: 500, textTransform: 'none', ml: -1 }}
          onClick={() => {
            setSent(false);
            setOpen(true);
          }}
        >
          Yêu cầu hoàn tiền
        </Button>
      )}
      {open && (
        <RefundForm
          id={id}
          title={title}
          paid={paid}
          items={items}
          close={() => setOpen(false)}
          success={() => {
            setOpen(false);
            setSent(true);
          }}
        />
      )}
    </Stack>
  );
}

function useRefundConfirmation() {
  const [prompt, setPrompt] = useState<{
    message: string;
    confirm: () => void;
  } | null>(null);
  const ask = (message: string, confirm: () => void) => setPrompt({ message, confirm });
  const cancel = () => setPrompt(null);
  const dialog = prompt && (
    <Stack spacing={1} sx={{ p: 2 }}>
      <Alert severity="info">{prompt.message}</Alert>
      <Stack direction="row" sx={{ justifyContent: 'flex-end', gap: 1 }}>
        <Button onClick={cancel}>Quay lại</Button>
        <Button
          variant="contained"
          onClick={() => {
            cancel();
            prompt.confirm();
          }}
        >
          Xác nhận
        </Button>
      </Stack>
    </Stack>
  );
  return { ask, dialog };
}

function RefundForm({
  id,
  title,
  paid,
  items,
  close,
  success,
}: RefundProps & { items: Scope[]; close: () => void; success: () => void }) {
  const { ask, dialog } = useRefundConfirmation();
  const save = useSave('/contracts/requests/' + id + '/refund-requests');
  const [selection, select] = useState(() => scopeKey(items.find((x) => !x.blocked)!));
  const [file, attach] = useState<File | null>(null);
  const [key] = useState(() => crypto.randomUUID());
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState(false);
  const busy = reading || save.isPending;
  const s = items.find((x) => scopeKey(x) === selection);
  return (
    <Drawer
      open
      sx={{ zIndex: (theme) => theme.zIndex.modal }}
      anchor="right"
      onClose={busy ? undefined : close}
      slotProps={{
        paper: { role: 'dialog', 'aria-labelledby': 'refund-title', sx: { width: 'min(100vw,560px)' } },
      }}
    >
      <DialogTitle id="refund-title" sx={{ pr: 6 }}>
        Yêu cầu hoàn tiền
        <IconButton
          aria-label="Đóng"
          disabled={busy}
          onClick={close}
          sx={{ position: 'absolute', right: 12, top: 10 }}
        >
          <CloseRounded />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers inert={!!dialog}>
        <Stack
          id="refund-form"
          component="form"
          spacing={2.25}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!s || s.blocked || busy || (file && file.size > 5242880)) return;
            const data = new FormData(e.currentTarget);
            const amount = Number(data.get('amount'));
            const reason = String(data.get('reason')).trim();
            if (!reason) return;
            ask('Gửi yêu cầu hoàn ' + money(amount) + ' cho ' + scopeLabel(s) + '?', async () => {
              setReading(true);
              setReadError(false);
              try {
                save.mutate(
                  {
                    key,
                    amount,
                    occurrenceId: s.occurrenceId,
                    category: data.get('category'),
                    reason,
                    evidence: await encode(file),
                  },
                  { onSuccess: success },
                );
              } catch {
                setReadError(true);
              } finally {
                setReading(false);
              }
            });
          }}
        >
          {title && (
            <Stack spacing={0.25}>
              <Typography sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{title}</Typography>
              <Typography variant="body2" color="text.secondary">
                Tổng đã thanh toán · {paid}
              </Typography>
            </Stack>
          )}
          <TextField
            select
            label="Khoản thanh toán cần hoàn"
            value={selection}
            disabled={busy}
            onChange={(e) => {
              attach(null);
              select(e.target.value);
              save.reset();
              setReadError(false);
            }}
          >
            {items.map((x) => (
              <MenuItem
                key={scopeKey(x)}
                value={scopeKey(x)}
                sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}
              >
                {scopeLabel(x)}
              </MenuItem>
            ))}
          </TextField>
          {!s || s.blocked ? (
            <Alert severity="info">
              {(s?.blocked && blocks[s.blocked]) || 'Khoản thu chưa đủ điều kiện hoàn tiền'}
            </Alert>
          ) : (
            <>
              <Stack spacing={0.5} sx={{ bgcolor: 'action.hover', p: 1.5, borderRadius: 2 }}>
                <Typography variant="body2">
                  Đã thu {money(s.collected)}
                  {s.returned > 0 && ' · Đã hoàn ' + money(s.returned)}
                  {s.held > 0 && ' · Đang giữ ' + money(s.held)}
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Có thể hoàn tối đa {money(s.available)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Hạn gửi {time(s.deadline)}
                </Typography>
              </Stack>
              <TextField
                key={selection}
                label="Số tiền (đ)"
                name="amount"
                type="number"
                required
                defaultValue={s.available}
                slotProps={{
                  htmlInput: {
                    readOnly: !s.partial,
                    min: s.partial ? 1 : s.available,
                    max: s.available,
                    step: 1,
                  },
                }}
              />
              <TextField select required name="category" label="Lý do hoàn tiền" defaultValue="">
                {Object.entries(categories).map(([k, v]) => (
                  <MenuItem key={k} value={k}>
                    {v}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                multiline
                minRows={3}
                required
                name="reason"
                label="Mô tả chi tiết"
                placeholder="Bạn gặp vấn đề gì với dịch vụ?"
                onChange={(e) =>
                  e.target.setCustomValidity(e.target.value.trim() ? '' : 'Vui lòng nhập mô tả')
                }
                slotProps={{ htmlInput: { maxLength: 2000 } }}
              />
              <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                <Button
                  component="label"
                  size="small"
                  variant="outlined"
                  startIcon={<AttachFileRounded />}
                >
                  {file ? 'Đổi tệp' : 'Đính kèm chứng cứ'}
                  <input
                    key={selection + String(!!file)}
                    type="file"
                    accept="image/png,image/jpeg,application/pdf"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      opacity: 0,
                      cursor: 'pointer',
                    }}
                    tabIndex={-1}
                    onChange={(e) => {
                      attach(e.target.files?.[0] ?? null);
                      setReadError(false);
                    }}
                  />
                </Button>
                {file && (
                  <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                    {file.name}
                    <Button
                      size="small"
                      onClick={() => {
                        attach(null);
                        setReadError(false);
                      }}
                    >
                      Gỡ tệp
                    </Button>
                  </Typography>
                )}
                <Typography
                  variant="caption"
                  color={file && file.size > 5242880 ? 'error.main' : 'text.secondary'}
                >
                  {file && file.size > 5242880
                    ? 'Tệp vượt quá 5 MB'
                    : 'Tùy chọn · PDF, PNG, JPEG tối đa 5 MB'}
                </Typography>
              </Stack>
              <Typography variant="body2" color="text.secondary">
                Quản lý sẽ xem xét yêu cầu của bạn trước khi hoàn tiền.
              </Typography>
            </>
          )}
          {readError && <Alert severity="error">Không đọc được tệp. Vui lòng chọn lại.</Alert>}
          {save.isError && <Alert severity="error">{errorText(save.error)}</Alert>}
        </Stack>
      </DialogContent>
      {dialog ?? (
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button disabled={busy} onClick={close}>
            Hủy
          </Button>
          <Button
            type="submit"
            form="refund-form"
            variant="contained"
            disabled={busy || !s || !!s.blocked || (file?.size ?? 0) > 5242880}
          >
            Gửi yêu cầu
          </Button>
        </DialogActions>
      )}
    </Drawer>
  );
}
type Review = {
  id: string;
  request_id: string;
  occurrence_id?: string;
  description: string;
  status: string;
  requested: number;
  approved: number;
  reason: string;
  category: string;
  submitted_at: string;
  review_by: string;
  decision_note: string;
  decided_at: string;
  internal_note: string;
  transfer_reference: string;
  transferred_at: string;
  cancellation_reason: string;
  closed_at: string;
  evidence: boolean;
  receipt: boolean;
  payout: string;
  commission: number;
  transfer_due: number;
  payment_reference: string;
  inspector_share: number;
  commission_share: number;
  deposit_amount: number;
  balance_amount: number;
};
async function download(id: string, kind: string) {
  const confirmation = kind === 'CONFIRMATION';
  const path = confirmation ? '/confirmation' : '/documents/' + kind;
  const { data } = await api.get<Blob>('/refund-requests/' + id + path, { responseType: 'blob' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = confirmation ? 'hoan-tien-' + id.slice(0, 8) + '.pdf' : kind + '-' + id;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
type ReviewProps = {
  manager?: boolean;
  customer?: boolean;
  active?: boolean;
  requests?: ServiceRequest[];
  selected?: string | null;
  onSelect?: (id: string | null) => void;
  onInvoice?: (id: string, paid: boolean) => void;
  onStatement?: (id: string) => void;
  onDeposit?: (id: string, name: string) => void;
};
const shortCode = (id: string) => 'RF-' + id.slice(0, 8).toUpperCase();
function ReviewChip({ status }: { status: string }) {
  const colors = {
    SUBMITTED: 'warning',
    APPROVED: 'info',
    REJECTED: 'error',
    COMPLETED: 'success',
    CANCELLED: 'default',
  } as const;
  return (
    <Chip
      size="small"
      label={labels[status] ?? status}
      color={colors[status as keyof typeof colors] ?? 'default'}
      variant="outlined"
      sx={{ fontWeight: 600 }}
    />
  );
}
function Line({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)',
        columnGap: { xs: 1, sm: 2 },
        alignItems: 'baseline',
        overflowWrap: 'anywhere',
      }}
    >
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{ fontWeight: 600, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
      >
        {value}
      </Typography>
    </Box>
  );
}
function Reference({ code }: { code: string }) {
  const [result, setResult] = useState('');
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(''), 2500);
    return () => clearTimeout(timer);
  }, [result]);
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.5,
        maxWidth: '100%',
        verticalAlign: 'middle',
      }}
    >
      <span>{code}</span>
      <IconButton
        size="small"
        aria-label={'Sao chép ' + code}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setResult('Đã sao chép');
          } catch {
            setResult('Hãy sao chép thủ công');
          }
        }}
      >
        <ContentCopyRounded fontSize="inherit" />
      </IconButton>
      {result && (
        <Typography component="span" role="status" variant="caption">
          {result}
        </Typography>
      )}
    </Box>
  );
}

type RefundEvent = { label: string; at?: string; note?: string };
function RefundTimeline({ events, status }: { events: RefundEvent[]; status: string }) {
  const tone =
    status === 'COMPLETED'
      ? 'success.main'
      : status === 'REJECTED'
        ? 'error.main'
        : status === 'CANCELLED'
          ? 'text.secondary'
          : 'primary.main';
  return (
    <Stack spacing={1.5}>
      <Typography variant="subtitle2">Lịch sử xử lý</Typography>
      <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {events.map(({ label, at, note }, index) => {
          const last = index === events.length - 1;
          return (
            <Box
              component="li"
              key={label}
              sx={{
                position: 'relative',
                pl: 3,
                pb: last ? 0 : 1.75,
                '&::before': {
                  content: '""',
                  position: 'absolute',
                  left: 0,
                  top: 6,
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  bgcolor: last ? tone : 'text.disabled',
                },
                ...(!last && {
                  '&::after': {
                    content: '""',
                    position: 'absolute',
                    left: 4,
                    top: 17,
                    bottom: -4,
                    width: '1px',
                    bgcolor: 'divider',
                  },
                }),
              }}
            >
              <Stack
                direction="row"
                sx={{
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  flexWrap: 'wrap',
                  columnGap: 1,
                }}
              >
                <Typography variant="body2" sx={{ fontWeight: last ? 700 : 500 }}>
                  {label}
                </Typography>
                {at && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {time(at)}
                  </Typography>
                )}
              </Stack>
              {note && (
                <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>
                  {note}
                </Typography>
              )}
            </Box>
          );
        })}
      </Box>
    </Stack>
  );
}

function DongField({
  label,
  value,
  onChange,
  limit,
}: {
  label: string;
  value: number;
  onChange: (x: number) => void;
  limit: number;
}) {
  return (
    <TextField
      label={label}
      size="small"
      required
      value={value.toLocaleString('vi-VN')}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const digits = e.target.value.replaceAll('.', '');
        if (/^\d{0,14}$/.test(digits)) onChange(Number(digits));
      }}
      error={value > limit}
      helperText={value > limit ? 'Tối đa ' + money(limit) : undefined}
      slotProps={{ htmlInput: { inputMode: 'numeric' }, input: { endAdornment: '₫' } }}
    />
  );
}
function ReviewDetail({ v, props, close }: { v: Review; props: ReviewProps; close: () => void }) {
  const listed = props.requests?.find((r) => r.id === v.request_id);
  const order = useQuery({
    queryKey: ['contracts', 'requests', v.request_id],
    queryFn: () => contractApi.getRequest(v.request_id),
    enabled: !!v.request_id && !!(props.manager || props.customer) && !listed,
  });
  const req = order.data ?? listed;
  const occ = req?.occurrences?.find((o) => o.id === v.occurrence_id);
  const paymentReference = v.payment_reference || occ?.paymentReference;
  const first = v.status === 'SUBMITTED';
  const events: RefundEvent[] = [{ label: 'Gửi yêu cầu', at: v.submitted_at }];
  if (!first)
    events.push({
      label: v.status === 'REJECTED' ? 'Từ chối' : 'Duyệt yêu cầu',
      at: v.decided_at,
      note: v.decision_note,
    });
  if (v.status === 'COMPLETED' || v.status === 'CANCELLED')
    events.push({
      label: labels[v.status] ?? v.status,
      at: v.transferred_at || v.closed_at,
      note: v.cancellation_reason,
    });
  const completed = v.status === 'COMPLETED';
  const hasDocuments =
    (occ?.inspectionId && props.onInvoice) ||
    (req?.depositConfirmedAt && props.onDeposit) ||
    props.onStatement ||
    completed ||
    v.receipt ||
    v.evidence;
  const canAct = props.manager && (first || v.status === 'APPROVED');
  const [negative, setNegative] = useState(false);
  const noteField = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (negative) noteField.current?.focus();
  }, [negative]);
  const [amount, setAmount] = useState(v.requested);
  const [partial, setPartial] = useState(false);
  const [manual, setManual] = useState<{ inspector: number; commission: number } | null>(null);
  const [note, setNote] = useState('');
  const [file, attach] = useState<File | null>(null);
  const [problem, setProblem] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [reading, setReading] = useState(false);
  const save = useSave('/refund-requests/' + v.id + '/decision');
  const busy = reading || save.isPending || save.isSuccess;
  const action = first ? (negative ? 'REJECT' : 'APPROVE') : negative ? 'CANCEL' : 'COMPLETE';
  const approve = action === 'APPROVE';
  const reasonNeeded = negative || (approve && amount < v.requested);
  const commissionLeft = Math.max(
    0,
    (v.commission ?? 0) -
      (occ?.refunds ?? []).reduce(
        (sum, r) => sum + (r.status === 'COMPLETED' ? (r.platformCommissionAdjustment ?? 0) : 0),
        0,
      ),
  );
  const inspectorLimit = v.payout === 'PAID' ? amount : Math.min(amount, v.transfer_due ?? 0);
  const rate =
    occ?.commissionRate ?? (occ?.totalPrice ? (100 * (v.commission ?? 0)) / occ.totalPrice : null);
  const suggestedCommission = Math.min(amount, commissionLeft, Math.round((amount * (rate ?? 0)) / 100));
  const allocation = manual ?? {
    commission: suggestedCommission,
    inspector: rate === null ? 0 : Math.min(inspectorLimit, amount - suggestedCommission),
  };
  const { inspector, commission } = allocation;
  const remainder = amount - inspector - commission;
  const missingAllocation =
    !!v.occurrence_id && (rate === null || v.commission == null || v.transfer_due == null);
  const invalid =
    approve &&
    (missingAllocation ||
      amount < 1 ||
      amount > v.requested ||
      remainder < 0 ||
      commission > commissionLeft ||
      inspector > inspectorLimit);
  const primary = first
    ? negative
      ? 'Từ chối'
      : 'Duyệt hoàn tiền'
    : negative
      ? 'Hủy hoàn tiền'
      : 'Xác nhận đã chuyển';
  const message = primary + ' · ' + money(approve ? amount : v.approved || v.requested);
  const downloadFile = async (kind: string) => {
    try {
      await download(v.id, kind);
    } catch {
      setProblem('Không tải được tệp. Vui lòng thử lại.');
    }
  };
  return (
    <Stack
      component="form"
      sx={{ flex: 1, minHeight: 0 }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!canAct || busy || invalid || (reasonNeeded && !note.trim())) return;
        const data = new FormData(e.currentTarget);
        if (!confirming) {
          setConfirming(true);
          return;
        }
        setProblem('');
        setReading(true);
        try {
          const date = data.get('date');
          save.mutate(
            {
              action,
              amount: approve ? amount : 0,
              commission: approve ? commission : 0,
              inspector: approve ? inspector : 0,
              note: note.trim(),
              internal: data.get('internal'),
              reference: data.get('reference'),
              transferredAt: date ? date + '+07:00' : null,
              receipt: action === 'COMPLETE' ? await encode(file) : null,
            },
            { onError: () => setConfirming(false) },
          );
        } catch {
          setProblem('Không đọc được chứng từ.');
          setConfirming(false);
        } finally {
          setReading(false);
        }
      }}
    >
      <Stack
        spacing={2}
        useFlexGap
        sx={{ overflowY: 'auto', overflowWrap: 'anywhere', flex: 1, px: { xs: 2, sm: 3 }, py: 2 }}
      >
        <Stack
          spacing={1}
          sx={{
            bgcolor: 'action.hover',
            borderRadius: 1,
            py: 1.5,
            mx: { xs: -1, sm: -1.5 },
            px: { xs: 1, sm: 1.5 },
          }}
        >
          <Line
            label={completed ? 'Đã hoàn' : 'Số tiền yêu cầu'}
            value={
              <Box
                component="span"
                sx={{
                  fontWeight: 700,
                  fontSize: '1.35rem',
                  color: completed ? 'success.main' : 'text.primary',
                }}
              >
                {money(completed ? v.approved : v.requested)}
              </Box>
            }
          />
          {first && <Line label="Hạn phản hồi" value={time(v.review_by)} />}
          {completed && v.approved !== v.requested && (
            <Line label="Số tiền yêu cầu" value={money(v.requested)} />
          )}
          {!completed && v.approved > 0 && <Line label="Số tiền đã duyệt" value={money(v.approved)} />}
          {v.approved > 0 && (
            <>
              <Line label="Tiền đặt cọc" value={money(v.deposit_amount ?? 0)} />
              <Line label="Thanh toán còn lại" value={money(v.balance_amount ?? 0)} />
            </>
          )}
          {v.transfer_reference && (
            <Line label="Mã chuyển khoản" value={<Reference code={v.transfer_reference} />} />
          )}
        </Stack>
        <Stack spacing={1}>
          <Typography variant="subtitle2">Thông tin đơn hàng</Typography>
          <Line label="Công trình" value={req?.assetName || v.description} />
          {props.manager && req?.ownerCustomerName && (
            <Line label="Khách hàng" value={req.ownerCustomerName} />
          )}
          <Line
            label="Khoản thanh toán"
            value={
              paymentReference ? (
                <Reference code={paymentReference} />
              ) : v.occurrence_id ? (
                'Chuyến bay kiểm định'
              ) : (
                'Đặt cọc'
              )
            }
          />
          {!!occ?.totalPrice && <Line label="Giá trị đợt bay" value={money(occ.totalPrice)} />}
          {occ?.paymentConfirmedAt && (
            <Line label="Thanh toán lúc" value={time(occ.paymentConfirmedAt)} />
          )}
        </Stack>
        {hasDocuments && (
          <Stack spacing={1}>
            <Typography variant="subtitle2">Tài liệu và chứng từ</Typography>
            <Box
              sx={{
                display: 'grid',
                gap: 1,
                gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 200px),1fr))',
                '& > :last-child:nth-child(odd)': { gridColumn: '1 / -1' },
                '& button': { justifyContent: 'flex-start', px: 1.5, minHeight: 40 },
              }}
            >
              {occ?.inspectionId && props.onInvoice && (
                <Button
                  startIcon={<DownloadRounded />}
                  variant="outlined"
                  size="small"
                  onClick={() => props.onInvoice?.(occ.inspectionId!, true)}
                >
                  Biên lai thanh toán
                </Button>
              )}
              {req?.depositConfirmedAt && props.onDeposit && (
                <Button
                  startIcon={<DownloadRounded />}
                  variant="outlined"
                  size="small"
                  onClick={() => props.onDeposit?.(v.request_id, 'bien-lai-dat-coc.pdf')}
                >
                  Biên lai đặt cọc
                </Button>
              )}
              {props.onStatement && (
                <Button
                  startIcon={<DownloadRounded />}
                  variant="outlined"
                  size="small"
                  onClick={() => props.onStatement?.(v.request_id)}
                >
                  Bảng kê hợp đồng
                </Button>
              )}
              {v.evidence && (
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<AttachFileRounded />}
                  onClick={() => void downloadFile('EVIDENCE')}
                >
                  Tải chứng cứ
                </Button>
              )}
              {completed && (
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<DownloadRounded />}
                  onClick={() => void downloadFile('CONFIRMATION')}
                >
                  Xác nhận hoàn tiền
                </Button>
              )}
              {v.receipt && (
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<DownloadRounded />}
                  onClick={() => void downloadFile('RECEIPT')}
                >
                  Chứng từ chuyển khoản
                </Button>
              )}
            </Box>
          </Stack>
        )}
        <Divider />
        <Stack spacing={0.75}>
          <Typography variant="subtitle2">Lý do hoàn tiền</Typography>
          <Typography variant="body2">{categories[v.category] ?? v.category}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>
            {v.reason}
          </Typography>
        </Stack>
        {v.payout && (
          <Stack spacing={1}>
            <Line
              label="Chi trả kiểm định viên"
              value={
                v.payout === 'PAID'
                  ? 'Đã chi trả'
                  : v.payout === 'ELIGIBLE'
                    ? 'Đủ điều kiện chi trả'
                    : 'Chưa chi trả'
              }
            />
            <Line label="Còn phải chi" value={money(v.transfer_due ?? 0)} />
            <Line label="Hoa hồng gốc" value={money(v.commission ?? 0)} />
          </Stack>
        )}
        {v.approved > 0 && v.payout && (
          <Stack spacing={1}>
            <Line label="Điều chỉnh kiểm định viên" value={money(v.inspector_share ?? 0)} />
            <Line label="Giảm hoa hồng" value={money(v.commission_share ?? 0)} />
          </Stack>
        )}
        <Divider />
        <RefundTimeline events={events} status={v.status} />
        {v.internal_note && <Typography variant="body2">Ghi chú nội bộ · {v.internal_note}</Typography>}
        {canAct && (
          <>
            <Divider />
            <Stack spacing={2} sx={{ pointerEvents: confirming ? 'none' : 'auto' }} inert={confirming}>
              <Typography variant="subtitle2">
                {negative ? primary : first ? 'Phương án hoàn tiền' : 'Xác nhận chuyển khoản'}
              </Typography>
              {approve && (
                <>
                  <RadioGroup
                    row
                    value={partial ? 'part' : 'full'}
                    onChange={(_, x) => {
                      setPartial(x === 'part');
                      setAmount(v.requested);
                      setManual(null);
                    }}
                  >
                    <FormControlLabel
                      control={<Radio size="small" />}
                      value="full"
                      label="Toàn bộ yêu cầu"
                    />
                    <FormControlLabel control={<Radio size="small" />} value="part" label="Một phần" />
                  </RadioGroup>
                  {partial && (
                    <DongField
                      label="Số tiền duyệt"
                      value={amount}
                      limit={v.requested}
                      onChange={(n) => {
                        setAmount(n);
                        setManual(null);
                      }}
                    />
                  )}
                  {missingAllocation ? (
                    <Alert
                      severity="info"
                      action={
                        !order.isFetching && (
                          <Button onClick={() => void order.refetch()}>Thử lại</Button>
                        )
                      }
                    >
                      {order.isFetching
                        ? 'Đang tải thông tin phân bổ…'
                        : 'Chưa đủ dữ liệu để phân bổ khoản hoàn.'}
                    </Alert>
                  ) : (
                    <Stack
                      spacing={1.5}
                      sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 1.5 }}
                    >
                      <Stack
                        direction="row"
                        sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                      >
                        <Typography variant="subtitle2">Phân bổ khoản hoàn</Typography>
                        {v.occurrence_id && (
                          <Button size="small" onClick={() => setManual(manual ? null : allocation)}>
                            {manual ? 'Đặt lại' : 'Điều chỉnh'}
                          </Button>
                        )}
                      </Stack>
                      {v.occurrence_id &&
                        (manual ? (
                          <>
                            <DongField
                              label="Điều chỉnh kiểm định viên"
                              value={inspector}
                              limit={inspectorLimit}
                              onChange={(n) => setManual({ ...manual, inspector: n })}
                            />
                            <DongField
                              label="Giảm hoa hồng"
                              value={commission}
                              limit={commissionLeft}
                              onChange={(n) => setManual({ ...manual, commission: n })}
                            />
                          </>
                        ) : (
                          <>
                            <Line
                              label={
                                v.payout === 'PAID'
                                  ? 'Thu hồi từ kiểm định viên'
                                  : 'Giảm chi trả kiểm định viên'
                              }
                              value={money(inspector)}
                            />
                            <Line label="Giảm hoa hồng" value={money(commission)} />
                          </>
                        ))}
                      <Line label="Nền tảng chịu thêm" value={money(remainder)} />
                      <Divider />
                      <Line label="Tổng hoàn" value={money(amount)} />
                      {invalid && (
                        <Alert severity="error">Kiểm tra số tiền và phân bổ trước khi duyệt.</Alert>
                      )}
                      {remainder > 0 && (
                        <Alert severity="warning">Nền tảng sẽ chịu thêm {money(remainder)}.</Alert>
                      )}
                    </Stack>
                  )}
                </>
              )}
              {action === 'COMPLETE' ? (
                <>
                  <TextField required label="Mã chuyển khoản" name="reference" />
                  <TextField
                    type="datetime-local"
                    required
                    name="date"
                    label="Thời điểm chuyển (giờ Việt Nam)"
                    slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 1 } }}
                  />
                  <Attachment required onChange={attach} />
                </>
              ) : (
                <TextField
                  multiline
                  minRows={2}
                  required={reasonNeeded}
                  inputRef={noteField}
                  label={negative ? 'Lý do gửi khách hàng' : 'Phản hồi cho khách hàng'}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              )}
              {first && <TextField label="Ghi chú nội bộ" name="internal" size="small" />}
            </Stack>
          </>
        )}
      </Stack>
      <Stack
        spacing={1}
        sx={{ borderTop: '1px solid', borderColor: 'divider', px: { xs: 2, sm: 3 }, py: 1.5 }}
      >
        {problem && <Alert severity="error">{problem}</Alert>}
        {save.isError && <Alert severity="error">{errorText(save.error)}</Alert>}
        {confirming && (
          <Alert severity="info">
            {message}
            {approve && remainder > 0 ? ' · Nền tảng chịu thêm ' + money(remainder) : ''}
          </Alert>
        )}
        <Stack direction="row" sx={{ justifyContent: 'flex-end', gap: 1, flexWrap: 'wrap' }}>
          {!canAct ? (
            <>
              <Button variant="outlined" onClick={close}>
                Đóng
              </Button>
            </>
          ) : (
            <>
              <Button
                key={confirming ? 'back' : 'toggle'}
                color={confirming || negative ? 'primary' : 'error'}
                disabled={busy}
                onClick={() => {
                  if (confirming) setConfirming(false);
                  else setNegative(!negative);
                }}
              >
                {confirming || negative ? 'Quay lại' : first ? 'Từ chối' : 'Hủy trước khi chuyển'}
              </Button>
              <Button
                type="submit"
                color={negative ? 'error' : 'primary'}
                variant="contained"
                disabled={busy || invalid || (reasonNeeded && !note.trim())}
              >
                {confirming ? 'Xác nhận' : primary}
              </Button>
            </>
          )}
        </Stack>
      </Stack>
    </Stack>
  );
}
function inProgress(v: Review) {
  return v.status === 'SUBMITTED' || v.status === 'APPROVED';
}

function customerInterval(rows?: Review[]) {
  return rows?.some(inProgress) ? 2000 : 60000;
}

// Refresh dependent balances only on a transition, not on each polling tick.
function useRefundChanges(rows?: Review[], source?: string) {
  const cache = useQueryClient();
  const previous = useRef<{ source: string | undefined; rows: Review[] } | null>(null);
  useEffect(() => {
    if (!Array.isArray(rows)) return;
    const before = previous.current;
    previous.current = { source, rows };
    if (!before || before.source !== source || before.rows === rows) return;
    const changed = before.rows.filter(
      (old) => inProgress(old) && rows.find((v) => v.id === old.id)?.status !== old.status,
    );
    if (!changed.length) return;
    for (const requestId of new Set(changed.map((v) => v.request_id))) {
      void cache.invalidateQueries({ queryKey: ['refund-eligibility', requestId] });
    }
    for (const v of changed) {
      void cache.invalidateQueries({ queryKey: ['review', v.id] });
    }
    void cache.invalidateQueries({ queryKey: ['finance-history', 'customer'] });
    void cache.invalidateQueries({
      queryKey: contractQueryKeys?.requests?.() ?? ['contracts', 'requests'],
    });
    // A decision can move a row into a previously empty status filter.
    void cache.invalidateQueries({
      queryKey: ['refund-requests'],
      predicate: ({ queryKey }) => source !== 'head' || queryKey[1] !== 0 || queryKey[2] !== '',
    });
  }, [cache, rows, source]);
}

const headKey = ['refund-requests', 0, ''] as const;
export function RefundTabLabel({ manager, label }: { manager: boolean; label: string }) {
  const { data } = useQuery({
    queryKey: headKey,
    queryFn: () => get<Review[]>('/refund-requests?page=0'),
    enabled: false,
  });
  const count = Array.isArray(data)
    ? data.filter((v) => (manager ? v.status === 'SUBMITTED' : inProgress(v))).length
    : 0;
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
      {label}
      {count > 0 && (
        <Box
          component="span"
          sx={{
            borderRadius: 6,
            bgcolor: manager ? 'error.main' : 'primary.main',
            color: 'common.white',
            fontSize: 12,
            minWidth: 20,
            px: 0.75,
            lineHeight: '20px',
          }}
        >
          {count}
        </Box>
      )}
    </Box>
  );
}
async function fetchReviews() {
  const rows: Review[] = [];
  for (let page = 0; ; page++) {
    const batch = await get<Review[]>('/refund-requests?page=' + page);
    if (!Array.isArray(batch)) throw new Error('Invalid refund list');
    rows.push(...batch.slice(0, 20));
    if (batch.length <= 20) break;
    if (batch[0]?.id === batch[20]?.id) throw new Error('Repeated refund page');
  }
  return [...new Map(rows.map((v) => [v.id, v])).values()];
}
export function Reviews(props: ReviewProps) {
  const { manager = false, customer = false, active = true, requests = [] } = props;
  const [localId, setId] = useState<string | null>(() =>
    new URLSearchParams(location.search).get('review'),
  );
  const id = props.selected === undefined ? localId : props.selected;
  const open = props.onSelect ?? setId;
  const [status, filter] = useState('');
  const [search, setSearch] = useState('');
  const [page, go] = useState(1);
  const reviews = useQuery({
    queryKey: headKey,
    queryFn: fetchReviews,
    refetchInterval: (q) => (manager ? 2000 : customer ? customerInterval(q.state.data) : 60000),
    refetchIntervalInBackground: manager || customer,
  });
  const latest = reviews.data;
  useRefundChanges(customer ? latest : undefined, 'head');
  const detail = useQuery({
    queryKey: ['review', id],
    enabled: active && !!id,
    queryFn: () => get<Review>('/refund-requests/' + id),
  });
  const rows = Array.isArray(latest) ? latest : [];
  const selected = rows.find((v) => v.id === id);
  const item = selected ?? detail.data;
  if (!active) return null;
  if (!customer && !manager && !rows.length && !id) return null;
  const orders = new Map(requests.map((r) => [r.id, r]));
  const results = rows.filter((v) => {
    const req = orders.get(v.request_id);
    return (
      (!status || status === v.status) &&
      [v.description, req?.assetName, req?.ownerCustomerName, v.payment_reference, shortCode(v.id), v.id]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase().trim())
    );
  });
  const pages = Math.max(1, Math.ceil(results.length / 10));
  const current = Math.min(page, pages);
  const pending = rows.filter((v) => v.status === 'SUBMITTED');
  const approved = rows.filter((v) => v.status === 'APPROVED');
  const complete = rows.filter((v) => v.status === 'COMPLETED');
  const body = (
    <Stack spacing={2}>
      {reviews.isError && (
        <Alert severity="warning">
          Không tải được yêu cầu hoàn tiền.{' '}
          <Button onClick={() => void reviews.refetch()}>Thử lại</Button>
        </Alert>
      )}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0,1fr))' },
          gap: 1.5,
        }}
      >
        {(
          [
            ['SUBMITTED', 'Chờ xét duyệt', pending, 'warning.main'],
            ['APPROVED', 'Chờ chuyển tiền', approved, 'info.main'],
            ['COMPLETED', 'Đã hoàn tiền', complete, 'success.main'],
          ] as const
        ).map(([key, label, items, color]) => (
          <Paper
            key={key}
            variant="outlined"
            sx={{ overflow: 'hidden', borderColor: status === key ? color : 'divider' }}
          >
            <ButtonBase
              aria-pressed={status === key}
              onClick={() => {
                filter(status === key ? '' : key);
                go(1);
              }}
              sx={{
                width: '100%',
                p: 2,
                display: 'flex',
                flexDirection: { xs: 'row', sm: 'column' },
                alignItems: { xs: 'center', sm: 'stretch' },
                justifyContent: 'space-between',
                gap: 1,
                textAlign: 'left',
              }}
            >
              <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
                <Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: color }} />
                <Typography variant="body2">{label}</Typography>
                <Chip label={items.length} size="small" />
              </Stack>
              <Typography sx={{ fontWeight: 700, fontSize: { xs: 15, sm: 21 } }}>
                {money(items.reduce((sum, v) => sum + (v.approved || v.requested), 0))}
              </Typography>
            </ButtonBase>
          </Paper>
        ))}
      </Box>
      <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          sx={{ gap: 1.5, p: 2, alignItems: { md: 'center' } }}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mr: 'auto' }}>
            Yêu cầu hoàn tiền
          </Typography>
          <TextField
            label="Tìm kiếm"
            placeholder="Công trình, mã yêu cầu…"
            size="small"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              go(1);
            }}
          />
          <TextField
            select
            size="small"
            sx={{ minWidth: 195 }}
            label="Trạng thái hoàn tiền"
            value={status || 'ALL'}
            onChange={(e) => {
              filter(e.target.value === 'ALL' ? '' : e.target.value);
              go(1);
            }}
          >
            <MenuItem value="ALL">Tất cả trạng thái</MenuItem>
            {Object.entries(labels).map(([key, t]) => (
              <MenuItem key={key} value={key}>
                {t}
              </MenuItem>
            ))}
          </TextField>
        </Stack>
        <Box
          sx={{
            display: { xs: 'none', lg: 'grid' },
            gridTemplateColumns: manager
              ? '1fr 1.25fr 1fr 1.1fr 1.1fr 1.35fr 90px'
              : '1fr 1.25fr 1.1fr 1.1fr 1.35fr 90px',
            gap: 1.5,
            px: 2,
            py: 1.5,
            bgcolor: 'action.hover',
            color: 'text.secondary',
            fontSize: 12,
            fontWeight: 600,
            textTransform: 'uppercase',
          }}
        >
          <span>Ngày gửi</span>
          <span>Công trình</span>
          {manager && <span>Khách hàng</span>}
          <Box sx={{ textAlign: 'right' }}>Yêu cầu</Box>
          <span>Lý do</span>
          <span>Trạng thái</span>
          <span>Thao tác</span>
        </Box>
        {results.slice((current - 1) * 10, current * 10).map((v) => {
          const req = orders.get(v.request_id);
          return (
            <Box
              key={v.id}
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: 'minmax(0,1fr) auto',
                  lg: manager
                    ? '1fr 1.25fr 1fr 1.1fr 1.1fr 1.35fr 90px'
                    : '1fr 1.25fr 1.1fr 1.1fr 1.35fr 90px',
                },
                p: 2,
                gap: 1.5,
                alignItems: 'center',
                fontSize: 14,
                borderTop: '1px solid',
                borderColor: 'divider',
                overflowWrap: 'anywhere',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <Box>
                {v.submitted_at && (
                  <>
                    <div>
                      {new Date(v.submitted_at).toLocaleDateString('vi-VN', {
                        timeZone: 'Asia/Ho_Chi_Minh',
                      })}
                    </div>
                    <Typography variant="caption" color="text.secondary">
                      {new Date(v.submitted_at).toLocaleTimeString('vi-VN', {
                        timeZone: 'Asia/Ho_Chi_Minh',
                      })}
                    </Typography>
                  </>
                )}
              </Box>
              <Box>
                <strong>{req?.assetName || v.description}</strong>
                <Typography sx={{ display: 'block' }} variant="caption" color="text.secondary">
                  {shortCode(v.id)}
                </Typography>
              </Box>
              {manager && <span>{req?.ownerCustomerName || '—'}</span>}
              <Box sx={{ textAlign: 'right', fontWeight: 600 }}>{money(v.requested)}</Box>
              <span>{categories[v.category] ?? '—'}</span>
              <Box>
                <ReviewChip status={v.status} />
              </Box>
              <Button
                size="small"
                sx={{ gridColumn: { xs: '1 / -1', lg: 'auto' } }}
                variant={manager && inProgress(v) ? 'outlined' : 'text'}
                onClick={() => open(v.id)}
              >
                {manager && inProgress(v)
                  ? v.status === 'SUBMITTED'
                    ? 'Xem xét'
                    : 'Xử lý'
                  : 'Chi tiết'}
              </Button>
            </Box>
          );
        })}
        {!results.length && (
          <Typography sx={{ p: 4, textAlign: 'center' }} color="text.secondary">
            {reviews.isPending
              ? 'Đang tải…'
              : rows.length
                ? 'Không có yêu cầu phù hợp'
                : 'Chưa có yêu cầu hoàn tiền'}
          </Typography>
        )}
        {pages > 1 && (
          <Pagination sx={{ p: 2 }} count={pages} page={current} onChange={(_, n) => go(n)} />
        )}
      </Paper>
    </Stack>
  );
  return (
    <>
      {manager || customer ? (
        body
      ) : (
        <Accordion>
          <AccordionSummary>Yêu cầu hoàn tiền</AccordionSummary>
          <AccordionDetails>{body}</AccordionDetails>
        </Accordion>
      )}
      <Drawer
        anchor="right"
        open={!!id}
        onClose={() => open(null)}
        slotProps={{
          paper: {
            role: 'dialog',
            'aria-label': 'Chi tiết hoàn tiền',
            sx: { width: 'min(100vw, 596px)', overflow: 'hidden' },
          },
        }}
      >
        <Stack
          direction="row"
          sx={{
            px: { xs: 2, sm: 3 },
            py: 1.75,
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Box>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                Chi tiết hoàn tiền
              </Typography>
              {item && <ReviewChip status={item.status} />}
            </Stack>
            {id && (
              <Typography variant="caption" color="text.secondary">
                <Reference code={shortCode(id)} />
              </Typography>
            )}
          </Box>
          <IconButton aria-label="Đóng" onClick={() => open(null)}>
            <CloseRounded />
          </IconButton>
        </Stack>
        {item ? (
          <ReviewDetail key={item.id + item.status} v={item} props={props} close={() => open(null)} />
        ) : (
          <Typography sx={{ p: 3 }}>{detail.isError ? 'Không thể mở hồ sơ' : 'Đang tải…'}</Typography>
        )}
      </Drawer>
    </>
  );
}
const numbers = {
  paymentDays: 'Hạn tất toán (ngày)',
  depositDays: 'Hạn cọc (ngày)',
  reviewDays: 'Hạn phản hồi (ngày)',
  paymentPercent: 'Trần tất toán (%)',
  depositPercent: 'Trần cọc (%)',
  ceiling: 'Trần mỗi phạm vi (đ, 0 là không giới hạn)',
};
const options = {
  allowPartial: 'Cho phép hoàn một phần',
  allowDeposit: 'Cho phép ngoại lệ cọc',
  includeDeposit: 'Tính cả cọc đã phân bổ',
  alerts: 'Cảnh báo quá hạn',
};
type Policy = {
  id: number;
  rules: Record<string, number | boolean>;
  note: string;
  actor: string;
  effectiveAt: string;
};
export function Policies() {
  const path = '/admin/refund-policies';
  const query = useQuery({ queryKey: ['refund-policy'], queryFn: () => get<Policy[]>(path) });
  const save = useSave(path);
  const current = query.data?.[0];
  if (!current) return null;
  return (
    <Accordion sx={{ mb: 2 }}>
      <AccordionSummary>Chính sách hoàn tiền</AccordionSummary>
      <AccordionDetails>
        <Stack
          spacing={2}
          component="form"
          key={current.id}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const rules: Policy['rules'] = {};
            for (const k of Object.keys(numbers)) rules[k] = Number(f.get(k));
            for (const k of Object.keys(options)) rules[k] = f.has(k);
            save.mutate({
              rules,
              note: f.get('note'),
              effectiveAt: new Date(f.get('effective') + '+07:00').toISOString(),
            });
          }}
        >
          {Object.entries(numbers).map(([k, v]) => (
            <TextField
              key={k}
              name={k}
              label={v}
              type="number"
              required
              defaultValue={current.rules[k]}
            />
          ))}
          {Object.entries(options).map(([k, v]) => (
            <FormControlLabel
              key={k}
              control={<Checkbox defaultChecked={!!current.rules[k]} name={k} />}
              label={v}
            />
          ))}
          <TextField
            name="effective"
            type="datetime-local"
            required
            label="Hiệu lực (giờ Việt Nam)"
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField name="note" label="Lý do thay đổi" required />
          <Button type="submit" disabled={save.isPending}>
            Lưu phiên bản mới
          </Button>
          {save.isError && <Alert severity="error">{errorText(save.error)}</Alert>}
          {query.data?.map((p) => (
            <details key={p.id}>
              <summary>
                #{p.id} · {time(p.effectiveAt)} · {p.note} · {p.actor || 'Hệ thống'}
              </summary>
              {Object.entries({ ...numbers, ...options }).map(([k, label]) => (
                <div key={k}>
                  {label} · {typeof p.rules[k] === 'boolean' ? (p.rules[k] ? 'Bật' : 'Tắt') : p.rules[k]}
                </div>
              ))}
            </details>
          ))}
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}

export function Impacts() {
  const q = useInspectorImpacts();
  const [params, setParams] = useSearchParams();
  const id = params.get('review');
  const selected = q.data?.find((x) => x.id === id);
  function open(review?: string) {
    const next = new URLSearchParams(params);
    if (review) {
      next.set('review', review);
      next.delete('occurrence');
    } else next.delete('review');
    setParams(next);
  }
  if (!id && !q.data?.length) return null;
  return (
    <>
      <Accordion>
        <AccordionSummary expandIcon={<ExpandMoreRounded />}>
          <Typography variant="subtitle2">Điều chỉnh chi trả ({q.data?.length ?? 0})</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Stack divider={<Divider />}>
            {q.data?.map((x) => (
              <ButtonBase
                key={x.id}
                onClick={() => open(x.id)}
                sx={{
                  textAlign: 'left',
                  py: 1.5,
                  gap: 1,
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  '&:hover': { bgcolor: 'action.hover' },
                }}
              >
                <Stack sx={{ overflowWrap: 'anywhere' }}>
                  <Typography variant="subtitle2">{x.project || shortCode(x.id)}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {shortCode(x.id)} · {time(x.closed_at || x.decided_at)}
                  </Typography>
                </Stack>
                <Stack sx={{ alignItems: 'end', ml: 'auto' }} spacing={0.5}>
                  <Typography variant="subtitle2">{money(x.inspector_share)}</Typography>
                  <ReviewChip status={x.status} />
                </Stack>
              </ButtonBase>
            ))}
          </Stack>
        </AccordionDetails>
      </Accordion>
      <Drawer
        anchor="right"
        open={!!id}
        onClose={() => open()}
        slotProps={{
          paper: {
            role: 'dialog',
            'aria-label': 'Điều chỉnh chi trả',
            sx: { width: 'min(100vw,596px)', overflow: 'hidden' },
          },
        }}
      >
        <Stack
          direction="row"
          sx={{ px: { xs: 2, sm: 3 }, py: 1.75, justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Box>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                Điều chỉnh chi trả
              </Typography>
              {selected && <ReviewChip status={selected.status} />}
            </Stack>
            {selected && (
              <Typography variant="caption" color="text.secondary">
                <Reference code={shortCode(selected.id)} />
              </Typography>
            )}
          </Box>
          <IconButton aria-label="Đóng" onClick={() => open()}>
            <CloseRounded />
          </IconButton>
        </Stack>
        <Divider />
        <Stack
          spacing={2}
          useFlexGap
          sx={{ overflowY: 'auto', overflowWrap: 'anywhere', flex: 1, px: { xs: 2, sm: 3 }, py: 2 }}
        >
          {selected ? (
            <>
              <Stack
                spacing={1}
                sx={{
                  bgcolor: 'action.hover',
                  borderRadius: 1,
                  py: 1.5,
                  mx: { xs: -1, sm: -1.5 },
                  px: { xs: 1, sm: 1.5 },
                }}
              >
                <Line
                  label={
                    selected.status === 'APPROVED'
                      ? 'Đang giữ'
                      : selected.status === 'CANCELLED'
                        ? 'Đã giải phóng'
                        : selected.assessed
                          ? 'Khoản thu hồi'
                          : 'Giảm chi trả'
                  }
                  value={
                    <Box component="span" sx={{ fontWeight: 700, fontSize: '1.35rem' }}>
                      {money(selected.inspector_share)}
                    </Box>
                  }
                />
                {selected.assessed && <Line label="Còn phải thu hồi" value={money(selected.recovery)} />}
              </Stack>
              <Stack spacing={1}>
                <Typography variant="subtitle2">Thông tin đơn hàng</Typography>
                <Line label="Công trình" value={selected.project || '—'} />
                <Line label="Khách hàng" value={selected.customer || '—'} />
                <Line label="Đợt bay" value={selected.occurrence_index} />
              </Stack>
              <Divider />
              <RefundTimeline
                status={selected.status}
                events={[
                  { label: 'Duyệt yêu cầu', at: selected.decided_at },
                  ...(selected.closed_at
                    ? [
                        {
                          label: selected.status === 'CANCELLED' ? 'Đã hủy điều chỉnh' : 'Đã ghi nhận điều chỉnh',
                          at: selected.closed_at,
                        },
                      ]
                    : []),
                ]}
              />
            </>
          ) : (
            <Typography>{q.isLoading ? 'Đang tải…' : 'Không tìm thấy điều chỉnh chi trả.'}</Typography>
          )}
        </Stack>
        <Divider />
        <Box sx={{ px: { xs: 2, sm: 3 }, py: 1.5, textAlign: 'right' }}>
          <Button variant="outlined" onClick={() => open()}>
            Đóng
          </Button>
        </Box>
      </Drawer>
    </>
  );
}
