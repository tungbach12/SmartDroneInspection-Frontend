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
  Dialog,
  DialogContent,
  DialogTitle,
  DialogActions,
} from '@mui/material';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { contractQueryKeys } from '../../api/contractApi';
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
            <Typography variant="body2">{review.decision_note || 'Chưa có ghi chú từ quản lý.'}</Typography>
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
  const cache = useQueryClient();
  const first = useQuery({
    queryKey: ['refund-requests', 0, ''],
    queryFn: () => get<Review[]>('/refund-requests?page=0'),
  });
  const current = first.data?.slice(0, 20).filter((v) => v.request_id === id) ?? [];
  const missing = visible
    .filter((s) => !current.some((v) => (v.occurrence_id ?? null) === s.occurrenceId))
    .map(scopeKey);
  const older = useQuery({
    queryKey: ['refund-history', id, missing, first.data?.[0]?.id],
    enabled: (first.data?.length ?? 0) > 20 && missing.length > 0,
    refetchInterval: (query) => customerInterval(query.state.data),
    refetchIntervalInBackground: true,
    queryFn: async () => {
      const remaining = new Set(missing);
      const matches: Review[] = [];
      for (let page = 1; remaining.size; page++) {
        const data = await cache.fetchQuery({
          queryKey: ['refund-requests', page, ''],
          queryFn: () => get<Review[]>('/refund-requests?page=' + page),
          staleTime: 0,
        });
        for (const v of data.slice(0, 20)) {
          if (v.request_id === id && remaining.delete(v.occurrence_id ?? 'deposit')) matches.push(v);
        }
        if (data.length <= 20) break;
      }
      return matches;
    },
  });
  useRefundChanges(older.data, 'older');
  if (!items.length) return scopes.isError ? <Alert severity="error">{errorText(scopes.error)}</Alert> : null;
  return (
    <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
      {sent && <Alert severity="success">Đã gửi yêu cầu hoàn tiền.</Alert>}
      {visible.map((s) => {
        const review = [...current, ...(older.data ?? [])].find(
          (v) => (v.occurrence_id ?? null) === s.occurrenceId,
        );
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

function RefundForm({
  id,
  title,
  paid,
  items,
  close,
  success,
}: RefundProps & { items: Scope[]; close: () => void; success: () => void }) {
  const save = useSave('/contracts/requests/' + id + '/refund-requests');
  const [selection, select] = useState(() => scopeKey(items.find((x) => !x.blocked)!));
  const [file, attach] = useState<File | null>(null);
  const [key] = useState(() => crypto.randomUUID());
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState(false);
  const busy = reading || save.isPending;
  const s = items.find((x) => scopeKey(x) === selection);
  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      aria-labelledby="refund-title"
      onClose={busy ? undefined : close}
      slotProps={{ paper: { sx: { m: { xs: 1.5, sm: 4 }, width: { xs: 'calc(100% - 24px)', sm: '100%' } } } }}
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
      <DialogContent dividers>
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
            if (!reason || !window.confirm('Gửi yêu cầu hoàn ' + money(amount) + '?')) return;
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
                <Button component="label" size="small" variant="outlined" startIcon={<AttachFileRounded />}>
                  {file ? 'Đổi tệp' : 'Đính kèm chứng cứ'}
                  <input
                    key={selection + String(!!file)}
                    type="file"
                    accept="image/png,image/jpeg,application/pdf"
                    style={{ position: 'absolute', inset: 0, width: '100%', opacity: 0, cursor: 'pointer' }}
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
    </Dialog>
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
  const data = (
    await api.get<Blob>('/refund-requests/' + id + '/documents/' + kind, { responseType: 'blob' })
  ).data;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = kind + '-' + id;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function ReviewDetail({ v, manager }: { v: Review; manager: boolean }) {
  const first = v.status === 'SUBMITTED';
  const [action, set] = useState(first ? 'APPROVE' : 'COMPLETE'),
    [file, attach] = useState<File | null>(null);
  const save = useSave('/refund-requests/' + v.id + '/decision');
  return (
    <Stack spacing={2} sx={{ overflowWrap: 'anywhere' }}>
      <Typography>
        {v.description} · {v.request_id} · {v.payment_reference || v.occurrence_id || 'Cọc ngoại lệ'}
      </Typography>
      <Typography>
        {time(v.submitted_at)} · {categories[v.category]} · {money(v.requested)}
        <br />
        {v.reason}
      </Typography>
      {v.evidence && <Button onClick={() => void download(v.id, 'EVIDENCE')}>Tải chứng cứ</Button>}
      <Alert severity="info">
        {labels[v.status]} · {first ? 'Hạn phản hồi ' + time(v.review_by) : time(v.decided_at)}{' '}
        {v.approved ? money(v.approved) : ''} {v.decision_note}
      </Alert>
      {v.approved > 0 && (
        <Typography>
          Cọc {money(v.deposit_amount)} · Phần còn lại {money(v.balance_amount)}
        </Typography>
      )}
      {v.closed_at && (
        <Typography>
          {time(v.transferred_at || v.closed_at)} · {v.transfer_reference || v.cancellation_reason}
        </Typography>
      )}
      {v.receipt && <Button onClick={() => void download(v.id, 'RECEIPT')}>Tải chứng từ</Button>}
      {v.payout && (
        <Typography>
          Inspector · {v.payout} · Còn chi {money(v.transfer_due ?? 0)} · Hoa hồng {money(v.commission ?? 0)}
          <br />
          Điều chỉnh Inspector {money(v.inspector_share)} · Giảm hoa hồng {money(v.commission_share)}
        </Typography>
      )}
      {v.internal_note && <Typography>Ghi chú nội bộ · {v.internal_note}</Typography>}
      {manager && (first || v.status === 'APPROVED') && (
        <Stack
          component="form"
          spacing={2}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const n = (k: string) => Number(f.get(k));
            if (window.confirm('Xác nhận thao tác với yêu cầu ' + v.id + '?'))
              save.mutate({
                action,
                note: f.get('note'),
                amount: n('amount'),
                inspector: n('inspector'),
                commission: n('commission'),
                internal: f.get('internal'),
                reference: f.get('reference'),
                transferredAt: f.get('date') ? new Date(f.get('date') + '+07:00').toISOString() : null,
                receipt: action === 'COMPLETE' ? await encode(file) : null,
              });
          }}
        >
          <TextField select label="Quyết định" value={action} onChange={(e) => set(e.target.value)}>
            {Object.entries(
              first
                ? { APPROVE: 'Duyệt', REJECT: 'Từ chối' }
                : { COMPLETE: 'Xác nhận đã chuyển', CANCEL: 'Hủy trước khi chuyển' },
            ).map(([k, t]) => (
              <MenuItem key={k} value={k}>
                {t}
              </MenuItem>
            ))}
          </TextField>
          {action === 'APPROVE' && (
            <>
              <TextField
                type="number"
                name="amount"
                slotProps={{ htmlInput: { min: 1, max: v.requested, step: 1 } }}
                required
                label="Số tiền duyệt"
                defaultValue={v.requested}
              />
              {v.occurrence_id && (
                <>
                  <TextField
                    type="number"
                    name="inspector"
                    label="Giảm chi hoặc thu hồi Inspector"
                    defaultValue={0}
                  />
                  <TextField type="number" name="commission" label="Giảm hoa hồng" defaultValue={0} />
                </>
              )}
              <Typography>Phần chưa phân bổ do nền tảng chịu. Cần giải thích nếu duyệt ít hơn.</Typography>
            </>
          )}
          {action === 'COMPLETE' ? (
            <>
              <TextField name="reference" required label="Mã chuyển khoản" />
              <TextField
                type="datetime-local"
                name="date"
                label="Thời điểm chuyển (giờ Việt Nam)"
                required
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 1 } }}
              />
              <Attachment required onChange={attach} />
            </>
          ) : (
            <TextField
              name="note"
              required={action !== 'APPROVE'}
              label="Phản hồi cho khách hàng"
              multiline
            />
          )}
          {first && <TextField name="internal" label="Ghi chú nội bộ" />}
          <Button type="submit" variant="contained" disabled={save.isPending || save.isSuccess}>
            Xác nhận
          </Button>
          {save.isError && <Alert severity="error">{errorText(save.error)}</Alert>}
        </Stack>
      )}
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
    void cache.invalidateQueries({ queryKey: contractQueryKeys?.requests?.() ?? ['contracts', 'requests'] });
    // A decision can move a row into a previously empty status filter.
    void cache.invalidateQueries({
      queryKey: ['refund-requests'],
      predicate: ({ queryKey }) => source !== 'head' || queryKey[1] !== 0 || queryKey[2] !== '',
    });
  }, [cache, rows, source]);
}

export function Reviews({ manager = false, customer = false }: { manager?: boolean; customer?: boolean }) {
  const [id, open] = useState<string | null>(() => new URLSearchParams(location.search).get('review')),
    [page, go] = useState(0),
    [status, filter] = useState('');
  const [expanded, setExpanded] = useState(!!id);
  const [notice, setNotice] = useState(false);
  const lastHead = useRef<string | null | undefined>(undefined);
  const atHead = page === 0 && !status;
  const reviews = useQuery({
    queryKey: ['refund-requests', page, status],
    queryFn: () => get<Review[]>('/refund-requests?page=' + page + (status ? '&status=' + status : '')),
    refetchInterval: (query) =>
      customer ? customerInterval(query.state.data) : manager && atHead ? 2000 : 60000,
    refetchIntervalInBackground: manager || customer,
  });
  // Watch recent requests without changing the active page or filter.
  const inbox = useQuery({
    queryKey: ['refund-requests', 0, ''],
    queryFn: () => get<Review[]>('/refund-requests?page=0'),
    enabled: (manager || customer) && !atHead,
    refetchInterval: (query) => (customer ? customerInterval(query.state.data) : 2000),
    refetchIntervalInBackground: true,
  });
  const latest = atHead ? reviews.data : inbox.data;
  useRefundChanges(customer ? latest : undefined, 'head');
  useRefundChanges(customer && !atHead ? reviews.data : undefined, page + ':' + status);
  useEffect(() => {
    if (!manager || !latest) return;
    const head = latest[0]?.id ?? null;
    const initial = lastHead.current === undefined;
    const changed = head !== lastHead.current;
    lastHead.current = head;
    if (atHead) setNotice(false);
    if (
      !changed ||
      !(initial ? latest.some((v) => v.status === 'SUBMITTED') : latest[0]?.status === 'SUBMITTED')
    )
      return;
    setExpanded(true);
    if (!atHead) setNotice(true);
  }, [manager, latest, atHead]);
  const detail = useQuery({
    queryKey: ['review', id],
    enabled: !!id,
    queryFn: () => get<Review>('/refund-requests/' + id),
    refetchInterval: (query) =>
      customer && query.state.data && inProgress(query.state.data) && !latest?.some((v) => v.id === id)
        ? 2000
        : false,
    refetchIntervalInBackground: customer,
  });
  if (reviews.isError && !id)
    return (
      <Alert severity="warning">
        Không tải được yêu cầu hoàn tiền. <Button onClick={() => void reviews.refetch()}>Thử lại</Button>
      </Alert>
    );
  if (!id && !status && !page && !reviews.data?.length) return null;
  return (
    <>
      {notice && !atHead && (
        <Alert
          severity="info"
          action={
            <Button
              onClick={() => {
                go(0);
                filter('');
                setExpanded(true);
              }}
            >
              Xem ngay
            </Button>
          }
        >
          Có yêu cầu hoàn tiền mới
        </Alert>
      )}
      <Accordion expanded={expanded} onChange={(_, value) => setExpanded(value)}>
        <AccordionSummary>Yêu cầu hoàn tiền</AccordionSummary>
        <AccordionDetails>
          <Stack spacing={1}>
            <TextField
              select
              size="small"
              value={status}
              label="Trạng thái hoàn tiền"
              onChange={(e) => {
                filter(e.target.value);
                go(0);
              }}
            >
              <MenuItem value="">Tất cả</MenuItem>
              {Object.entries(labels).map(([k, t]) => (
                <MenuItem key={k} value={k}>
                  {t}
                </MenuItem>
              ))}
            </TextField>
            {reviews.data?.slice(0, 20).map((v) => (
              <Paper variant="outlined" key={v.id} sx={{ p: 1, overflowWrap: 'anywhere' }}>
                <Button onClick={() => open(v.id)}>
                  {labels[v.status]} · {money(v.approved || v.requested)}
                </Button>{' '}
                {v.description} · {time(v.submitted_at)} · {v.id}
              </Paper>
            ))}
            {!reviews.data?.length && 'Không có yêu cầu phù hợp'}
            <Stack direction="row">
              <Button disabled={!page} onClick={() => go(page - 1)}>
                Trước
              </Button>
              <Button disabled={(reviews.data?.length ?? 0) <= 20} onClick={() => go(page + 1)}>
                Tiếp
              </Button>
            </Stack>
          </Stack>
        </AccordionDetails>
      </Accordion>
      <Dialog open={!!id} onClose={() => open(null)} fullWidth>
        <DialogTitle>Chi tiết yêu cầu</DialogTitle>
        <DialogContent>
          {detail.data ? (
            <ReviewDetail key={detail.data.status} v={detail.data} manager={manager} />
          ) : detail.isError ? (
            'Không thể mở hồ sơ'
          ) : (
            'Đang tải…'
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => open(null)}>Đóng</Button>
        </DialogActions>
      </Dialog>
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
            <TextField key={k} name={k} label={v} type="number" required defaultValue={current.rules[k]} />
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
  const q = useQuery({
    queryKey: ['refund-impacts'],
    queryFn: () =>
      get<
        {
          id: string;
          occurrence_id: string;
          inspector_share: number;
          recovery: number;
          assessed: boolean;
          status: string;
        }[]
      >('/refund-requests/impacts'),
  });
  if (!q.data?.length) return null;
  return (
    <Accordion defaultExpanded={location.search.includes('review=')}>
      <AccordionSummary>Điều chỉnh chi trả</AccordionSummary>
      <AccordionDetails>
        {q.data
          .filter(
            (x) =>
              !new URLSearchParams(location.search).get('review') ||
              x.id === new URLSearchParams(location.search).get('review'),
          )
          .map((x) => (
            <Typography key={x.id} sx={{ overflowWrap: 'anywhere' }}>
              Kỳ {x.occurrence_id} ·{' '}
              {x.status === 'APPROVED'
                ? 'Đang giữ'
                : x.status === 'CANCELLED'
                  ? 'Đã giải phóng'
                  : x.recovery
                    ? 'Cần thu hồi'
                    : x.assessed
                      ? 'Đã thu hồi'
                      : 'Giảm chi trả'}{' '}
              · {money(x.assessed ? x.recovery : x.inspector_share)}
            </Typography>
          ))}
      </AccordionDetails>
    </Accordion>
  );
}
