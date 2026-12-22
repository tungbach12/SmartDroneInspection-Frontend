import { useMemo, useState } from 'react';
import {
  Avatar,
  Box, TextField, Alert,
  Button,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { AdminTableToolbar } from '@/features/admin/components/AdminTableToolbar';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import { contractApi, type ManagerFinanceHistoryPage } from '../../api/contractApi';
import type { LedgerFilters } from './CashMetrics';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type {
  ContractDepositHistoryItem,
  ManagerFinanceHistoryItem,
} from '../../api/contractApi';
import {
  buildManagerRevenueLedgerRows, cashRows,
  filterAndSortManagerRevenueLedgerRows,
  getLedgerMethodOptions,
  resolvePaymentMethodLabel,

} from '../managerRevenueLedger';
import {
  buildDepositReceiptFileName,
  getInitials,
  money,
} from './financeFormatters';

export type RevenueSortOrder = 'DATE_DESC' | 'DATE_ASC' | 'AMOUNT_DESC' | 'SECONDARY_DESC';

interface PlatformRevenueLedgerSectionProps {
  items: readonly ManagerFinanceHistoryItem[];
  deposits: readonly ContractDepositHistoryItem[];
  customerAvatarUrls?: Record<string, string> | undefined;
  page: number;
  pageSize: number;
  totalElements: number;
  onPageChange: (nextPage: number) => void;
  ledger:ManagerFinanceHistoryPage | undefined;
  busy:boolean;
  filters:LedgerFilters;
  onFilters:(next:LedgerFilters)=>void;
  onSelectDeposit: (deposit: ContractDepositHistoryItem) => void;
  onSelectSettlement: (item: ManagerFinanceHistoryItem) => void;
  onDownloadDepositReceipt: (requestId: string, fileName: string) => void;
}

export function PlatformRevenueLedgerSection({
  items,
  deposits,
  customerAvatarUrls,
  page,
  pageSize,
  totalElements,
  onPageChange,
  filters,onFilters,ledger,busy,
  onSelectDeposit,
  onSelectSettlement,
  onDownloadDepositReceipt,
}: PlatformRevenueLedgerSectionProps) {
  const { locale, t, formatDate } = useLocale();
  const vi=locale==='vi';
  const [exporting,setExporting]=useState(false);
  const [failed,setFailed]=useState(false);
  const [advanced,setAdvanced]=useState(false);
  const server=ledger?.movements!==undefined;
  const ledgerRows=useMemo(()=>ledger?.movements ? cashRows(ledger.movements) : buildManagerRevenueLedgerRows(items,deposits),[items,deposits,ledger]);
  const change=(key:keyof LedgerFilters,value:string)=>{
    const next={...filters};
    if(value && value!=='ALL' && value!=='DATE_DESC') next[key]=value;
    else delete next[key];
    onFilters(next);
  };
  const clearAll=()=>onFilters({});
  const hasActiveFilter=Object.keys(filters).length>0;
  const filteredRows=server?ledgerRows:filterAndSortManagerRevenueLedgerRows(ledgerRows,{
    typeFilter:filters.kind==='DEPOSIT'||filters.kind==='SETTLEMENT'?filters.kind:'ALL',
    statusFilter:filters.status==='PAID_ONLY'||filters.status==='REFUNDED'?filters.status:'ALL',
    methodFilter:filters.method??'ALL',search:filters.search??'',sortOrder:(filters.sort??'DATE_DESC') as RevenueSortOrder,
  });
  const methodOptions=ledger?.methods ? [{value:'ALL',label:t('All methods')},...ledger.methods.map(value=>({value,label:resolvePaymentMethodLabel(value,t)}))] : getLedgerMethodOptions(ledgerRows,t);
  const formatShortDate=(value:string|null)=>value ? formatDate(value,{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Asia/Ho_Chi_Minh'}) : '—';
  const counts=ledger?.counts ?? {ALL:ledgerRows.length,DEPOSIT:deposits.length,SETTLEMENT:items.length} as Record<string,number>;
  const names:Record<string,string>={
    DEPOSIT:vi?'Đặt cọc':'Contract deposit', SETTLEMENT:vi?'Thanh toán phần còn lại':'Remaining settlement',
    PAYOUT:vi?'Trả kiểm định viên':'Inspector payout',ADVANCE:vi?'Ứng trước':'Advance',
    REFUND:vi?'Hoàn tiền':'Refund',IN:vi?'Tiền vào':'Incoming',OUT:vi?'Tiền ra':'Outgoing',
    DISBURSED:vi?'Đã chi kiểm định viên':'Inspector payments',
  };
  const rangeError=!!((filters.from && filters.to && filters.from>filters.to) || (filters.min && filters.max && Number(filters.min)>Number(filters.max)));
  async function exportFile(){
    setExporting(true);setFailed(false);
    try {
      const cells=[[vi?'Ngày':'Date',t('Asset / Contract'),vi?'Đối tượng':'Party',t('Type'),t('Method'),vi?'Mã giao dịch':'Reference','VND']];
      const sheet=(v:string)=>'"'+v.replaceAll('"','""')+'"';
      let count=0;
      for(let i=0;count<totalElements;i++){
        const batch=await contractApi.listManagerFinanceHistory(i,100,'CASH',filters);
        if(batch.totalElements!==totalElements || !batch.movements?.length) throw new Error();
        for(const r of cashRows(batch.movements)){
          cells.push([formatShortDate(r.confirmedAt),r.assetName??'',r.customerName??'',names[r.movement!.kind]??'',resolvePaymentMethodLabel(r.method,t),r.reference??'',String(r.collectedAmount)]);
          count++;
        }
      }
      const csv=cells.map(row=>row.map((v,i)=>sheet(i!==6 && /^[\s]*[=+@-]/.test(v)?"'"+v:v)).join(',')).join('\r\n');
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
      link.download='MF4.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000);
    } catch {setFailed(true);}finally{setExporting(false);}
  }
  if(!server && !ledgerRows.length) return <EmptyState title={t('No revenue records yet')}/>;
  return (
    <Stack spacing={0}>
      <AdminTableToolbar
        searchValue={filters.search??''}
        onSearchChange={value=>change('search',value)}
        searchPlaceholder={vi?'Tên hồ sơ, người nhận, mã giao dịch…':t('Search asset, customer, reference…')}
        searchLabel={t('Search revenue')}
        visibleCount={server ? totalElements : filteredRows.length}
        totalCount={ledger?.counts?.ALL??ledgerRows.length}
        onClearAll={clearAll}
        filters={[
          {key:'type',label:t('Type'),value:filters.kind??'ALL',width:175,
            options:[{value:'ALL',label:t('All types')+' ('+(counts.ALL??0)+')'},...Object.entries(names).map(([value,label])=>({value,label:counts[value]!=null?label+' ('+counts[value]+')':label}))],
            onChange:v=>change('kind',v)},
          {key:'status',label:t('Status'),value:filters.status??'ALL',width:130,
            options:[{value:'ALL',label:t('All statuses')},{value:'PAID_ONLY',label:vi?'Thu chưa hoàn':t('Paid only')},{value:'REFUNDED',label:vi?'Đã hoàn tiền':'Refunded'}],onChange:v=>change('status',v)},
          {key:'method',label:t('Method'),value:filters.method??'ALL',options:methodOptions,onChange:v=>change('method',v),width:130},
          {key:'sort',label:t('Sort'),value:filters.sort??'DATE_DESC',width:135,allValue:'DATE_DESC',
            options:[{value:'DATE_DESC',label:vi?'Mới nhất':'Newest first'},{value:'DATE_ASC',label:vi?'Cũ nhất':'Oldest first'},
              {value:'AMOUNT_DESC',label:vi?'Số tiền giảm dần':'Amount descending'},{value:'SECONDARY_DESC',label:t('Highest commission')}],onChange:v=>change('sort',v)},
        ]}
      />
      <Stack direction="row" sx={{gap:1,mb:1,alignItems:'center',flexWrap:'wrap'}}>
        <Button size="small" aria-expanded={advanced} onClick={()=>setAdvanced(!advanced)}>{vi?'Lọc thêm':'More filters'} {advanced?'−':'+'}</Button>
        {hasActiveFilter && <Button size="small" color="inherit" onClick={clearAll}>{vi?'Đặt lại':'Reset filters'}</Button>}
        {Object.entries(filters).filter(([k])=>['from','to','min','max','proof'].includes(k)).map(([k,v])=><Button key={k} size="small" onClick={()=>change(k as keyof LedgerFilters,'')}>{({from:vi?'Từ ngày':'From',to:vi?'Đến ngày':'To',min:vi?'Tối thiểu':'Min',max:vi?'Tối đa':'Max',proof:vi?'Chứng từ':'Proof'} as Record<string,string>)[k]} {v==='YES'?(vi?'Có':'Yes'):v==='NO'?(vi?'Thiếu':'Missing'):v} ×</Button>)}
        <Button size="small" sx={{ml:'auto'}} startIcon={<DownloadRoundedIcon/>} onClick={()=>void exportFile()} disabled={busy||exporting||!totalElements}>{vi?'Xuất CSV':'Export CSV'}</Button>
      </Stack>
      {advanced && <Stack direction="row" sx={{gap:1,flexWrap:'wrap',pb:2,pt:1}}>
        {(['from','to','min','max'] as const).map(k=><TextField key={k} size="small" sx={{width:170}}
          type={k==='from'||k==='to'?'date':'number'} slotProps={{inputLabel:{shrink:true},htmlInput:{min:k==='min'||k==='max'?0:undefined}}}
          label={{from:vi?'Từ ngày':'From',to:vi?'Đến ngày':'To',min:vi?'Từ số tiền (₫)':'Min (₫)',max:vi?'Đến số tiền (₫)':'Max (₫)'}[k]}
          value={filters[k]??''} onChange={e=>change(k,e.target.value)}/>)}
        <TextField size="small" select slotProps={{select:{native:true},inputLabel:{shrink:true}}} label={vi?'Chứng từ tiền ra':'Transfer proof'} value={filters.proof??'ALL'} onChange={e=>change('proof',e.target.value)}>
          <option value="ALL">{vi?'Tất cả':'All'}</option><option value="YES">{vi?'Có chứng từ':'Attached'}</option><option value="NO">{vi?'Thiếu chứng từ':'Missing'}</option>
        </TextField>
      </Stack>}
      {rangeError && <Alert severity="warning">{vi?'Giá trị bắt đầu vượt giá trị kết thúc.':'Invalid range.'}</Alert>}
      {failed && <Alert severity="error">{vi?'Không thể xuất. Hãy tải lại danh sách.':'Refresh the list before exporting.'}</Alert>}
      <Paper
        aria-busy={busy}
        variant="outlined"
        sx={{
          opacity:busy?0.55:1, pointerEvents:busy?"none":"auto",borderRadius: '12px',
          overflow: 'hidden',
          bgcolor: 'background.paper',
          boxShadow: 'none',
        }}
      >
        {filteredRows.length === 0 ? (
          <Box sx={{ p: 4 }}>
            <EmptyState
              title={t('No matching revenue records')}
              description={t('Try adjusting your search or clearing the active filters.')}
              action={
                hasActiveFilter ? (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={clearAll}
                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                  >
                    {t('Clear filters')}
                  </Button>
                ) : undefined
              }
            />
          </Box>
        ) : (
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table
              size="small"
              sx={{
                '&& .MuiTableHead-root .MuiTableCell-root, && .MuiTableBody-root .MuiTableCell-root': {
                  px: { xs: 0.75, xl: 1.25 },
                  py: 1.25,
                },
                '&& .MuiTableHead-root .MuiTableCell-root': { whiteSpace: 'nowrap' },
                '&& .MuiTableHead-root .MuiTableCell-root:first-of-type, && .MuiTableBody-root .MuiTableCell-root:first-of-type': {
                  pl: { xs: 1.25, xl: 2 },
                },
                '&& .MuiTableHead-root .MuiTableCell-root:last-of-type, && .MuiTableBody-root .MuiTableCell-root:last-of-type': {
                  pr: { xs: 1.25, xl: 1.5 },
                },
              }}
            >
              <TableHead>
                <TableRow sx={{ bgcolor: 'background.default' }}>
                  <TableCell>{t('Date')}</TableCell>
                  <TableCell>{t('Asset / Contract')}</TableCell>
                  <TableCell>{vi?'Đối tượng':'Counterparty'}</TableCell>
                  <TableCell>{t('Payment type')}</TableCell>
                  <TableCell>{t('Method & Reference')}</TableCell>
                  <TableCell align="right">{vi?'Số tiền':'Amount'}</TableCell>
                  <TableCell align="right">
                    <Box
                      component="span"
                      sx={{
                        display: 'inline-block',
                        whiteSpace: 'normal',
                        lineHeight: 1.2,
                        textAlign: 'right',
                        maxWidth: 92,
                      }}
                    >
                      {t('Platform commission')}
                    </Box>
                  </TableCell>
                  <TableCell align="right">{t('Actions')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredRows.map((row) => {
                  const customerAvatar = row.customerId
                    ? customerAvatarUrls?.[row.customerId]
                    : undefined;
                  const methodLabel = vi && row.method==='MANUAL_WIRE' ? 'Chuyển khoản' : resolvePaymentMethodLabel(row.method, t);
                  const isDeposit = row.kind === 'DEPOSIT';
                  const balanceSharePct =
                    !isDeposit && row.totalContractValue > 0 && row.depositAllocatedAmount > 0
                      ? Math.round(
                          ((row.totalContractValue - row.depositAllocatedAmount) /
                            row.totalContractValue) *
                            100,
                        )
                      : null;
                  const receiptFileName = isDeposit
                    ? buildDepositReceiptFileName(row.requestId, row.deposit.receiptFileName)
                    : '';

                  return (
                    <TableRow
                      key={row.id}
                      hover
                      sx={{ cursor: 'pointer' }}
                      onClick={() =>
                        isDeposit
                          ? onSelectDeposit(row.deposit)
                          : onSelectSettlement(row.item)
                      }
                    >
                      <TableCell sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: 'text.secondary', fontSize: '0.8125rem' }}>
                        {formatShortDate(row.confirmedAt)}
                      </TableCell>
                      <TableCell sx={{ maxWidth: { md: 128, xl: 185 }, overflow: 'hidden' }}>
                        <Typography variant="body2" noWrap title={row.assetName ?? undefined} sx={{ fontWeight: 600 }}>
                          {row.assetName ?? t('Asset')}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                          {isDeposit
                            ? row.occurrenceCount > 1
                              ? `${row.occurrenceCount} ${t('occurrences')}`
                              : t('One-time')
                            : `${t('Occurrence')} #${row.occurrenceIndex}`}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ maxWidth: { md: 148, xl: 180 }, overflow: 'hidden' }}>
                        <Stack direction="row" spacing={0.875} sx={{ alignItems: 'center', minWidth: 0 }}>
                          <Avatar
                            src={customerAvatar}
                            aria-hidden="true"
                            sx={{
                              width: 24,
                              height: 24,
                              flexShrink: 0,
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              bgcolor: 'action.selected',
                              color: 'text.primary',
                            }}
                          >
                            {getInitials(row.customerName)}
                          </Avatar>
                          <Typography variant="body2" noWrap title={row.customerName ?? undefined} sx={{ fontWeight: 500, minWidth: 0 }}>
                            {row.customerName ?? '—'}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                          <Typography variant="body2">
                            {row.movement ? names[row.movement.kind] : isDeposit ? t('Deposit') : balanceSharePct!=null ? t('Remaining')+' ('+balanceSharePct+'%)':t('Full settlement')}
                          </Typography>
                          {row.movement?.kind==='SETTLEMENT' && row.refundedAmount>0 && <Typography variant="caption" color="text.secondary">{vi?'Đã hoàn':'Refunded'}</Typography>}
                          {row.movement && row.collectedAmount<0 && !row.movement.hasProof && <Typography variant="caption" color="text.secondary">{vi?'Thiếu chứng từ':'Missing proof'}</Typography>}
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ maxWidth: { md: 134, xl: 164 }, overflow: 'hidden' }}>
                        <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>
                          {methodLabel}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          noWrap
                          title={row.reference ?? undefined}
                          sx={{ fontFamily: 'monospace', fontSize: '0.75rem', display: 'block' }}
                        >
                          {row.reference ?? '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {row.movement && row.collectedAmount>0?'+':''}{money(row.collectedAmount, locale, row.currency)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        {isDeposit || row.collectedAmount<0 ? (
                          <Typography variant="body2" color="text.disabled">
                            —
                          </Typography>
                        ) : (
                          <>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {money(row.commissionAmount, locale, row.currency)}
                            </Typography>
                            {row.commissionRate != null && row.commissionAmount>0 && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                {row.commissionRate}%
                              </Typography>
                            )}
                          </>
                        )}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        {isDeposit ? (
                          <Stack direction="row" spacing={0.25} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
                            <Tooltip title={t('View details')}>
                              <IconButton
                                size="small"
                                aria-label={t('View details')}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onSelectDeposit(row.deposit);
                                }}
                                sx={{ color: 'text.secondary' }}
                              >
                                <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title={t('Download')}>
                              <IconButton
                                size="small"
                                aria-label={t('Download')}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onDownloadDepositReceipt(row.requestId, receiptFileName);
                                }}
                                sx={{ color: 'text.secondary' }}
                              >
                                <DownloadRoundedIcon sx={{ fontSize: 18 }} />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        ) : (
                          <Tooltip title={t('View details')}>
                            <IconButton
                              size="small"
                              aria-label={t('View details')}
                              onClick={(event) => {
                                event.stopPropagation();
                                onSelectSettlement(row.item);
                              }}
                              sx={{ color: 'text.secondary' }}
                            >
                              <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />
                            </IconButton>
                          </Tooltip>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <PaginationFooter
          page={page + 1}
          pageSize={pageSize}
          totalCount={
            server ? totalElements : hasActiveFilter ? filteredRows.length : totalElements + deposits.length
          }
          onPageChange={onPageChange}
          ariaLabel={t('Payment history pagination')}
        />
      </Paper>
    </Stack>
  );
}
