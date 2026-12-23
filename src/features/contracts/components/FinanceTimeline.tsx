import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import { useState } from 'react';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import { Alert, Box, Button, Menu, MenuItem, Stack, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { formatPaymentMethodLabel, money } from './finance/financeFormatters';
import type { OccurrenceFinanceHistoryDetail as Detail } from '../api/contractApi';

type Viewer = 'manager' | 'admin' | 'customer' | 'inspector';
const labels: Record<string,[string,string]> = {
  DEPOSIT_ALLOCATED:['Đã ghi nhận tiền cọc','Deposit allocated'],
  PAYMENT_DUE:['Chờ thanh toán','Payment due'],
  PAYMENT_SETTLED:['Đã trả phần còn lại','Balance paid'],
  REFUND_REQUESTED:['Đã gửi yêu cầu hoàn tiền','Refund requested'],
  REFUND_APPROVED:['Đã duyệt, chờ chuyển tiền','Refund approved, transfer pending'],
  REFUND_REJECTED:['Đã từ chối hoàn tiền','Refund declined'],
  REFUNDED:['Đã hoàn tiền','Refunded'],
  PARTIALLY_REFUNDED:['Đã hoàn một phần','Partially refunded'],
  PAYOUT_PAID:['Đã trả kiểm định viên','Inspector paid'],
  ADVANCED:['Đã ứng trước','Advance paid'],
  ADVANCE_RECOVERED:['Đã bù khoản ứng','Advance recovered'],
  PLATFORM_COST:['Chi phí công ty chịu','Platform cost'],
  ORDER_CANCELLED:['Đã hủy lệnh','Order cancelled'],
  ORDER_OPENED:['Đã tạo lệnh','Order created'],
  PAYOUT_HELD:['Tạm giữ khoản chi','Payout on hold'],
  HOLD_RELEASED:['Đã bỏ tạm giữ','Hold released'],
  PAID:['Đã thanh toán','Paid'], OVERDUE:['Quá hạn','Overdue'], PENDING:['Đang chờ','Pending'],
  ELIGIBLE:['Chờ chi','Ready for payout'], MANUAL_WIRE:['Chuyển khoản ngân hàng','Bank transfer'],
  SEPAY:['SePay','SePay'], VNPAY:['VNPay','VNPay']
};
export function settlementLabel(key:string,locale:string) {
  return labels[key]?.[locale==='vi'?0:1] ?? (locale==='vi'?'Giao dịch':'Transaction');
}
interface Entry {
  refundId?:string|null; kind:string; at:string; amount:number|null; reference?:string|null; requestReference?:string|null;
  actorName?:string|null; note?:string|null;
}
interface Timeline {
  dueAt?:string|null; lateDays?:number|null;
  entries:Entry[];
  proofs:Array<{id:string;kind:string;transferredAt:string;bank:string;maskedAccount:string;holder:string;reference:string}>;
}
const payouts=['PAYOUT_PAID','ADVANCED','PAYOUT_HELD','HOLD_RELEASED'];
const payments=['PAYMENT_DUE','PAYMENT_SETTLED','ORDER_CANCELLED','ORDER_OPENED'];
const refunds=['REFUND_REQUESTED','REFUND_APPROVED','REFUND_REJECTED','REFUNDED'];
export function groupTransactions(entries:Entry[],viewer:Viewer) {
  const groups=new Map<string,Entry[]>();
  for (const e of entries) {
    const payout=payouts.includes(e.kind);
    const payment=payments.includes(e.kind);
    const refund=refunds.includes(e.kind);
    if (viewer==='inspector' && !payout) continue;
    if (viewer==='customer' && !(payment || refund || e.kind==='DEPOSIT_ALLOCATED')) continue;
    let key=e.kind;
    if (refund) key='refund-'+(e.requestReference ?? e.reference ?? e.at);
    else if (payment) key='payment';
    else if (payout || e.kind==='ADVANCE_RECOVERED') key='payout';
    else if (e.kind==='PLATFORM_COST') {
      key=Array.from(groups).find(([,list])=>list.some(x=>x.kind==='REFUNDED' && x.reference===e.reference))?.[0] ?? 'cost-'+e.reference;
    } else if(e.kind!=='DEPOSIT_ALLOCATED') continue;
    const list=groups.get(key) ?? [];
    list.push(e);
    groups.set(key,list);
  }
  return Array.from(groups,([key,list])=>{
    const main=list.find(e=>['PAYMENT_SETTLED','PAYOUT_PAID','ADVANCED','REFUNDED','REFUND_REJECTED'].includes(e.kind))
      ?? list.find(e=>e.kind==='REFUND_APPROVED') ?? list.find(e=>e.kind==='PAYMENT_DUE') ?? list[list.length-1]!;
    return {key,list,main};
  }).sort((a,b)=>Date.parse(a.main.at)-Date.parse(b.main.at));
}

export function FinanceSummary({detail:d,viewer}:{detail:Detail;viewer:Viewer}) {
  const {locale,t}=useLocale();
  const vi=locale==='vi';
  const deposit=d.payment?.depositStatus==='PAID' ? d.payment.depositAmount ?? 0 : 0;
  const paid=d.paymentStatus==='PAID' || d.payment?.status==='PAID';
  const collected=paid ? d.paymentAmount ?? d.totalPrice : deposit;
  const refunded=d.refundedAmount ?? 0;
  const payout=d.payout?.finalPayoutAmount ?? ((d.payoutStatus ?? d.payout?.status)==='PAID' ? d.inspectorNetPayout : d.payout?.advance?.amount ?? 0);
  const net=collected==null || payout==null ? null : collected-refunded-payout;
  const status=viewer==='inspector' ? (d.payoutStatus ?? d.payout?.status) : d.settlementStatus ?? d.paymentStatus;
  if (viewer==='admin' || viewer==='manager') {
    const full=d.refundStatus==='FULL';
    const settled=(d.payoutStatus ?? d.payout?.status)==='PAID';
    const remaining=d.payout?.advance?.remainingToPay ?? d.inspectorNetPayout;
    const negative=net!=null && net<0;
    const amount=(value:number|null|undefined)=>money(value,locale,d.currency);
    const summaryLabel=negative
      ? full ? (vi?'Chi phí công ty chịu':'Cost to company') : (vi?'Công ty đã chi vượt số thu':'Outflow above collections')
      : (vi?'Số tiền còn lại':'Cash remaining');
    function flow(label:string,value:number|null|undefined,incoming=false){
      const sign=value!=null && value>0 ? (incoming?'+':'−') : '';
      return <Stack direction="row" sx={{alignItems:'baseline',justifyContent:'space-between',gap:1}}>
        <Typography variant="body2">{label}</Typography>
        <Typography variant="body2" sx={{fontWeight:650,fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap',
          color:sign ? (incoming?'success.dark':'error.main') : 'text.secondary'}}>{sign}{amount(value)}</Typography>
      </Stack>;
    }
    function confirmation(done:boolean,label:string){
      return <Stack direction="row" spacing={0.8} sx={{alignItems:'center'}}>
        {done ? <CheckCircleOutlineRounded color="success" sx={{fontSize:18}}/> : <ScheduleRounded color="action" sx={{fontSize:18}}/>}
        <Typography variant="body2">{label}</Typography>
      </Stack>;
    }
    return <Stack spacing={1.5}>
      <Stack direction="row" sx={{alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:1}}>
        <Typography variant="subtitle2">{vi?'Kỳ kiểm định':'Inspection'} #{d.occurrenceIndex}</Typography>
        <Box component="span" sx={{px:1.25,py:0.4,borderRadius:1,fontSize:13,fontWeight:600,
          bgcolor:full?'#fff1d7':'action.hover',color:full?'#854600':'text.primary'}}>
          {full ? (vi?'Đã hoàn tiền toàn bộ':'Fully refunded') : settlementLabel(status ?? 'PENDING',locale)}
        </Box>
      </Stack>
      <Stack spacing={1.2} sx={{px:1.75,py:1.5,borderRadius:2,border:1,borderColor:'divider'}}>
        {flow(vi?'Khách hàng đã trả':'Paid by customer',collected,true)}
        {refunded>0 && flow(vi?'Đã hoàn cho khách hàng':'Refunded to customer',refunded)}
        {flow(vi?'Đã trả kiểm định viên':'Paid to inspector',payout)}
        <Stack direction="row" sx={{pt:1.25,borderTop:1,borderColor:'divider',justifyContent:'space-between',alignItems:'baseline',gap:1}}>
          <Typography variant="subtitle2">{summaryLabel}</Typography>
          <Typography sx={{whiteSpace:'nowrap',fontWeight:750,fontVariantNumeric:'tabular-nums'}}>{amount(net==null?null:Math.abs(net))}</Typography>
        </Stack>
      </Stack>
      <Stack spacing={0.75}>
        <Typography variant="subtitle2">{vi?'Trạng thái thanh toán':'Payment status'}</Typography>
        {confirmation(full || paid,full ? (vi?'Đã hoàn đủ tiền cho khách hàng':'Customer fully refunded')
          : paid ? (vi?'Khách hàng đã thanh toán đủ':'Customer paid in full') : (vi?'Khách hàng chưa thanh toán đủ':'Customer balance outstanding'))}
        {confirmation(settled,settled ? (vi?'Đã trả đủ thù lao cho kiểm định viên':'Inspector paid in full')
          : (vi?'Còn phải trả kiểm định viên':'Still owed to inspector')+' · '+amount(remaining))}
        <Typography variant="body2" color="text.secondary">
          {vi?'Hoa hồng thực nhận':'Commission retained'} · <strong>{amount(full || !paid ? 0 : d.commissionAmount)}</strong>
        </Typography>
      </Stack>
    </Stack>;
  }
  function row(label:string,amount:number|null|undefined,highlight=false){
    return <Stack direction="row" spacing={2} sx={{justifyContent:'space-between',alignItems:'baseline',...(highlight && {pt:1,borderTop:1,borderColor:'divider'})}}>
      <Typography variant="body2" sx={{fontWeight:highlight?700:400}}>{label}</Typography>
      <Typography variant="body2" sx={{whiteSpace:'nowrap',fontVariantNumeric:'tabular-nums',fontWeight:700,color:amount!=null && amount<0?'error.main':'text.primary'}}>{money(amount,locale,d.currency)}</Typography>
    </Stack>;
  }
  return <Stack spacing={1} sx={{p:2,bgcolor:'action.hover',borderRadius:2}}>
    <Typography variant="subtitle2">{vi?'Kỳ kiểm định':'Inspection'} #{d.occurrenceIndex} · {settlementLabel(status ?? 'PENDING',locale)}</Typography>
    {viewer==='inspector' ? <>
      {d.inspectorNetPayout!==payout && row(vi?'Thù lao đã thỏa thuận':'Agreed payout',d.inspectorNetPayout)}
      <Box component="details">
        <Typography component="summary" variant="body2" sx={{cursor:'pointer',color:'primary.main'}}>{vi?'Cách tính thù lao':'Payout calculation'}</Typography>
        {row(t('Contract value'),d.totalPrice)}
        {row(vi?'Phí theo thỏa thuận':'Agreed fee',d.commissionAmount)}
      </Box>
      {row(t('Net received'),payout,true)}
      {d.payout?.method && <Typography variant="caption" color="text.secondary">{formatPaymentMethodLabel(d.payout.method,t)}</Typography>}
    </> : <>
      {row(t('Total paid'),collected)}
      {refunded>0 && row(t('Refunded amount'),refunded)}
        {refunded>0 && collected!=null && row(vi?'Thực trả sau hoàn':'Paid after refund',collected-refunded,true)}
        {deposit>0 && <Box component="details"><Typography component="summary" variant="body2" sx={{cursor:'pointer',color:'primary.main'}}>{vi?'Chi tiết khoản thu':'Payment breakdown'}</Typography>
          {row(t('Deposit deducted')+(d.payment?.depositRate!=null?' ('+d.payment.depositRate+'%)':''),deposit)}
          {paid && row(t('Final balance settled'),d.payment?.balanceAmount)}
        </Box>}
    </>}
  </Stack>;
}

export function FinanceTimeline({occurrenceId,viewer}:{occurrenceId:string;viewer:Viewer}) {
  const {locale,formatDateTime}=useLocale();
  const vi=locale==='vi';
  const internal=viewer==='manager'||viewer==='admin';
  const [failed,setFailed]=useState(false);
  const {data,isError,isLoading,refetch} = useFinanceTimeline(occurrenceId, viewer);
  async function download(id: string, refund = false) {
    setFailed(false);
    try { await downloadDocument(occurrenceId, id, refund); }
    catch { setFailed(true); }
  }
  const proofs=(data?.proofs ?? []).filter(p=>internal || p.kind===(viewer==='customer'?'REFUND':'PAYOUT'));
  const sectionStyle={
    borderTop:1,borderColor:'divider',
    '&[open] > summary > .expand':{transform:'rotate(180deg)'},
    '& > summary':{display:'flex',alignItems:'center',gap:1,py:1.35,cursor:'pointer'},
    '& > summary::-webkit-details-marker':{display:'none'}
  };
  const groups=groupTransactions(data?.entries ?? [],viewer);
  return <Stack spacing={0.5} sx={{overflowWrap:'anywhere'}}>

    {isLoading && '…'}
    {isError && <Alert severity="error" action={<Button onClick={()=>void refetch()}>{vi?'Thử lại':'Retry'}</Button>}>{vi?'Không tải được lịch sử.':'Could not load history.'}</Alert>}
    {failed && <Alert severity="error">{vi?'Không tải được biên lai.':'Could not download receipt.'}</Alert>}
    {groups.length>0 && <Box component="details" sx={sectionStyle}>
      <Box component="summary">
        <HistoryRounded fontSize="small" color="action"/>
        <Typography component="span" variant="subtitle2" sx={{flex:1}}>{vi?'Xem lịch sử giao dịch':'View transaction history'} ({groups.length})</Typography>
        <ExpandMoreRounded className="expand" color="action"/>
      </Box>
    {groups.map(({key,main,list})=>{
      const paidOut=['ADVANCED','PAYOUT_PAID'].includes(main.kind);
      const proof=proofs.find(p=>p.reference===main.reference && ((paidOut && p.kind==='PAYOUT')||(main.kind==='REFUNDED' && p.kind==='REFUND')));
      const title=viewer==='inspector' && paidOut ? (main.kind==='ADVANCED'?(vi?'Đã nhận ứng trước':'Advance received'):(vi?'Đã nhận tiền':'Payment received')) : settlementLabel(main.kind,locale);
      const request=list.find(e=>e.kind==='REFUND_REQUESTED');
      const due=key==='payment' && data?.dueAt;
      const hasSteps=list.length>1 || (due && main.kind!=='PAYMENT_DUE');
      const incoming=['DEPOSIT_ALLOCATED','PAYMENT_SETTLED'].includes(main.kind);
      const related=groups.filter(g=>
        (incoming && g.main.kind==='REFUNDED') ||
        (main.kind==='REFUNDED' && ['DEPOSIT_ALLOCATED','PAYMENT_SETTLED'].includes(g.main.kind)) ||
        (main.kind==='ADVANCED' && list.some(e=>e.kind==='ADVANCE_RECOVERED') && g.main.kind==='PAYMENT_SETTLED') ||
        (main.kind==='PAYMENT_SETTLED' && g.main.kind==='ADVANCED' && g.list.some(e=>e.kind==='ADVANCE_RECOVERED')));
      const expandable=Boolean(related.length || main.refundId || proof || hasSteps || due || main.reference || (internal && main.actorName) || (main.note && !(paidOut && proof)));
      function field(label:string,value?:string|null){
        return value && <Box sx={{display:'grid',gridTemplateColumns:'minmax(90px, 32%) 1fr',gap:1}}>
          <Typography variant="body2" color="text.secondary">{label}</Typography>
          <Typography variant="body2">{value}</Typography>
        </Box>;
      }
      function info(e:Entry){
        const method=e.note && ['MANUAL_WIRE','VNPAY','SEPAY'].includes(e.note);
        return <>
          {internal && field(vi?'Người xử lý':'Handled by',e.actorName)}
          {field(e.kind==='REFUND_REQUESTED' ? (vi?'Mã yêu cầu':'Request ID') : (vi?'Mã giao dịch':'Reference'),e.reference)}
          {e.note && !(paidOut && proof && e===main) && field(method ? (vi?'Hình thức':'Method') :
            e.kind==='REFUND_REQUESTED' ? (vi?'Lý do':'Reason') : (vi?'Ghi chú':'Note'),
            labels[e.note]?settlementLabel(e.note,locale):e.note)}
        </>;
      }
      return <Box component={expandable?"details":"div"} key={key} id={occurrenceId+key} name={'transactions-'+viewer+'-'+occurrenceId}
        sx={{borderBottom:1,borderColor:'divider','&[open] > summary > .expand':{transform:'rotate(180deg)'}}}>
        <Box component={expandable?"summary":"div"} sx={{display:'flex',gap:1,alignItems:'center',py:1.25,cursor:expandable?'pointer':'default','&:hover':{bgcolor:'action.hover'},'&::-webkit-details-marker':{display:'none'}}}>
          <Box component="span" sx={{flex:1}}>
            <Typography component="span" variant="body2" sx={{display:'block',fontWeight:550}}>{title}</Typography>
            <Typography component="span" variant="caption" color="text.secondary">{formatDateTime(main.at)}</Typography>
          </Box>
          {main.amount!=null && <Typography component="span" variant="body2" sx={{fontWeight:600,whiteSpace:'nowrap',fontVariantNumeric:'tabular-nums'}}>{money(main.amount,locale,'VND')}</Typography>}
          <ExpandMoreRounded className="expand" fontSize="small" color="action" sx={{visibility:expandable?'visible':'hidden'}}/>
        </Box>
        {expandable && <Stack spacing={1} sx={{p:1.5,mb:1.25,bgcolor:'action.hover',borderRadius:1.5}}>
          {request && request!==main && field(vi?'Lý do hoàn tiền':'Refund reason',request.note)}
          {info(main)}
          {related.length>0 && <Stack spacing={0.25}>
            <Typography variant="caption" color="text.secondary">{vi?'Giao dịch liên quan':'Related payments'}</Typography>
            {related.map(g=><Button key={g.key} size="small" sx={{justifyContent:'space-between',gap:1,textAlign:'left'}} onClick={()=>{
              const row=document.getElementById(occurrenceId+g.key);
              if(row instanceof HTMLDetailsElement){row.open=true;row.querySelector('summary')?.focus();row.scrollIntoView({block:'nearest'});}
            }}>{settlementLabel(g.main.kind,locale)} <span>{money(g.main.amount,locale,'VND')}</span></Button>)}
          </Stack>}
          {(proof || main.refundId) && <Stack direction="row" sx={{flexWrap:'wrap'}}>
            {main.refundId && <Button size="small" onClick={()=>void download(main.refundId!,true)}>{vi?'Tải biên lai hoàn tiền':'Download refund receipt'}</Button>}
            {proof && <Button size="small" onClick={()=>void download(proof.id)}>{vi?'Tải chứng từ chuyển khoản':'Download transfer proof'}</Button>}
          </Stack>}
          {due && !hasSteps && field(vi?'Hạn trả':'Due',formatDateTime(due))}
          {hasSteps && <Box component="details">
            <Typography component="summary" variant="body2" color="primary" sx={{cursor:'pointer',fontWeight:550,py:0.5}}>
              {vi?'Quá trình xử lý':'Processing history'}
            </Typography>
            {due && field(vi?'Hạn trả':'Due',formatDateTime(due)+((data?.lateDays ?? 0)>0 ? ' · '+data?.lateDays+(vi?' ngày trễ':' days late') : ''))}
            {list.map((e,i)=><Stack key={i} spacing={0.5} sx={{mt:1.5,pl:1.5,borderLeft:2,borderColor:'divider'}}>
              <Typography variant="body2" sx={{fontWeight:600}}>{settlementLabel(e.kind,locale)}</Typography>
              <Typography variant="caption" color="text.secondary">{formatDateTime(e.at)}</Typography>
              {(e.kind==='PLATFORM_COST'||e.kind==='ADVANCE_RECOVERED') && field(vi?'Số tiền':'Amount',money(e.amount,locale,'VND'))}
              {e!==main && info(e===request ? {...e,note:null} : e)}
            </Stack>)}
          </Box>}
        </Stack>}
      </Box>;
    })}
    </Box>}
    {proofs.length>0 && <Box component="details" sx={sectionStyle}>
      <Box component="summary">
        <ReceiptLongOutlined fontSize="small" color="action"/>
        <Typography component="span" variant="subtitle2" sx={{flex:1}}>{vi?'Xem chứng từ chuyển khoản':'View transfer receipts'} ({proofs.length})</Typography>
        <ExpandMoreRounded className="expand" color="action"/>
      </Box>
      {proofs.map(proof=><Stack key={proof.id} spacing={0.5} sx={{pl:1,py:1,borderTop:1,borderColor:'divider'}}>
        <Stack direction="row" sx={{alignItems:'center',justifyContent:'space-between',gap:1,flexWrap:'wrap'}}>
          <Typography variant="subtitle2">{proof.kind==='REFUND' ? (vi?'Hoàn tiền khách hàng':'Customer refund')
            : viewer==='inspector' ? (vi?'Thù lao của bạn':'Your payout') : (vi?'Trả thù lao kiểm định viên':'Inspector payout')}</Typography>
          <Button size="small" onClick={()=>void download(proof.id)}>{vi?'Tải chứng từ':'Download proof'}</Button>
        </Stack>
        <Typography variant="body2">{formatDateTime(proof.transferredAt)} · {proof.reference}</Typography>
        <Typography variant="body2" color="text.secondary">{proof.bank} · {proof.maskedAccount} · {proof.holder}</Typography>
      </Stack>)}
    </Box>}
  </Stack>;
}

function useFinanceTimeline(occurrenceId: string, viewer: Viewer) {
  return useQuery({
    queryKey: ['finance-timeline', occurrenceId, viewer],
    queryFn: async () => (await api.get<Timeline>('/contracts/finance-timeline/' + occurrenceId)).data,
    retry: false,
  });
}

async function downloadDocument(occurrenceId: string, id: string, refund: boolean) {
  const path = '/contracts/finance-timeline/' + occurrenceId;
  const suffix = refund ? '/refunds/' + id + '/receipt' : '/proofs/' + id;
  const { data: file } = await api.get<Blob>(path + suffix, { responseType: 'blob' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = (refund ? 'refund-' : 'transfer-') + id + '.' + file.type.split('/')[1];
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

export function ReceiptMenu({ occurrenceId, viewer, onPayment, busy }: {
  occurrenceId: string;
  viewer: Exclude<Viewer, 'inspector'>;
  onPayment?: (() => void) | undefined;
  busy?: boolean | undefined;
}) {
  const vi = useLocale().locale === 'vi';
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const { data, isLoading, refetch } = useFinanceTimeline(occurrenceId, viewer);
  const refunds = data?.entries.filter(e => e.kind === 'REFUNDED' && e.refundId) ?? [];

  async function downloadRefund(id: string) {
    setFailed(false);
    setPending(true);
    try {
      await downloadDocument(occurrenceId, id, true);
      setAnchor(null);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return <>
    <Button variant="outlined" size="small" startIcon={<DownloadRounded fontSize="small" />}
      aria-haspopup="menu" aria-expanded={!!anchor} disabled={busy || pending}
      sx={{ textTransform: 'none', borderRadius: '8px', fontWeight: 600 }}
      onClick={e => { setFailed(false); setAnchor(e.currentTarget); }}>
      {vi ? 'Tải biên lai' : 'Receipts'}
    </Button>
    <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
      {onPayment && <MenuItem onClick={() => { setAnchor(null); onPayment(); }}>
        {vi ? 'Biên lai thanh toán gốc (PDF)' : 'Original payment receipt (PDF)'}
      </MenuItem>}
      {refunds.map(e => (
        <MenuItem key={e.refundId} disabled={pending} sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}
          onClick={() => void downloadRefund(e.refundId!)}>
          {vi ? 'Biên lai hoàn tiền (PDF)' : 'Refund receipt (PDF)'}
          {refunds.length > 1 && ' · ' + (e.reference || e.at)}
        </MenuItem>
      ))}
      {!refunds.length && <MenuItem disabled={isLoading} onClick={() => void refetch()}>
        {isLoading ? '…' : vi ? 'Tải lại thông tin hoàn tiền' : 'Reload refund details'}
      </MenuItem>}
      {failed && <Alert severity="error">{vi ? 'Không tải được biên lai. Vui lòng thử lại.' : 'Download failed. Try again.'}</Alert>}
    </Menu>
  </>;
}
