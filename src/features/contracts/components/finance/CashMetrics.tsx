import { useState } from 'react';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { MetricCard } from '@/shared/ui/MetricCard';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { summaryMoney } from './financeFormatters';
import type { ManagerFinanceHistoryPage } from '../../api/contractApi';

export type LedgerFilters = Partial<Record<'kind'|'method'|'status'|'sort'|'search'|'proof'|'min'|'max'|'from'|'to',string>>;

export function CashMetrics({data, filters, setFilters, openPayouts}:{
  data:ManagerFinanceHistoryPage; filters:LedgerFilters;
  setFilters:(v:LedgerFilters)=>void; openPayouts:()=>void;
}) {
  const {locale,t}=useLocale();
  const vi=locale==='vi';
  const [breakdown,setBreakdown]=useState<string|null>(null);
  const s=data.summary;
  const money=(n:number)=>summaryMoney(n, locale, s.currency);
  const filtered=Object.entries(filters).some(([key,value])=>key!=='sort' && value && value!=='ALL');
  const commissionBase=data.commissionBase ?? 0;
  const rate=commissionBase>0 ? (s.totalCommissionEarned*100/commissionBase).toLocaleString(vi?'vi-VN':'en-US',{maximumFractionDigits:2})+'%' : '—';
  const out=s.totalRefunded+s.paidInspectorPayout;
  function card(label:string,amount:number,kind:string,caption:string,icon='wallet') {
    const action=()=>{
      if(kind==='IN'||kind===''){
        setBreakdown(prev=>prev===kind?null:kind);
      }else{
        setBreakdown(null);
        setFilters({kind});
      }
    };
    return <ButtonBase aria-expanded={kind==='IN'||kind===''?breakdown===kind:undefined} onClick={action} sx={{display:'block',textAlign:'left',borderRadius:2,'& > *':{height:'100%'},'&:focus-visible':{outline:'2px solid',outlineColor:'primary.main'}}}>
      <MetricCard label={label} value={money(amount)} subtext={caption} showTrend={false} iconType={icon}/>
    </ButtonBase>;
  }
  return <Stack spacing={1}>
    <Box sx={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,220px),1fr))',gap:2}}>
      {filtered ? <>
        <MetricCard label={vi?'Giao dịch khớp':'Matching transactions'} value={String(data.totalElements)} showTrend={false} iconType="building"/>
        {(s.transactionCount>0 || data.totalElements===0) && <MetricCard label={filters.kind==='DEPOSIT' ? (vi?'Tiền cọc đã thu':'Deposits collected') : (vi?'Tiền vào':'Incoming')} value={money(s.totalCustomerPaid)} showTrend={false}/>}
        {out>0 && <MetricCard label={vi?'Tiền ra':'Outgoing'} value={money(out)} showTrend={false}/>}
        {out>0 && s.transactionCount>0 && <MetricCard label={vi?'Chênh lệch':'Net cash'} value={money(s.totalCustomerPaid-out)} showTrend={false}/>}
        {(s.totalSettlementCollected??0)>0 && <MetricCard label={t('Commission earned')} value={money(s.totalCommissionEarned)} subtext={rate} showTrend={false}/>}
      </> : <>
        {card(t('Collected (Net cash)'),s.netPlatformInflow,'IN',(vi?'Đã thu ':'Gross ')+money(s.totalCustomerPaid)+' · '+s.transactionCount+(vi?' khoản thu':' payments'),'building')}
        {card(t('Net cash after Inspector payouts'),s.netPlatformInflow-s.paidInspectorPayout,'',(vi?'Đã hoàn ':'Refunded ')+money(s.totalRefunded))}
        {card(t('Commission earned'),s.totalCommissionEarned,'SETTLEMENT',rate+(vi?' trên ':' of ')+money(commissionBase))}
        {card(vi?'Đã chi kiểm định viên':'Inspector payments',s.paidInspectorPayout,'DISBURSED',(vi?'Tổng thù lao ':'Total fees ')+money(s.totalInspectorNetPayout),'shield')}
      </>}
    </Box>
    {!filtered && breakdown!==null && <Stack direction="row" sx={{flexWrap:'wrap',alignItems:'center',gap:1,py:1,borderBottom:1,borderColor:'divider'}}>
      <ButtonBase sx={{color:'primary.main',typography:'body2'}} onClick={()=>setFilters({kind:'IN'})}>{vi?'Thu ':'Collected '}{money(s.totalCustomerPaid)}</ButtonBase>
      <ButtonBase sx={{color:'primary.main',typography:'body2'}} onClick={()=>setFilters({kind:'REFUND'})}>− {vi?'Hoàn ':'Refunds '}{money(s.totalRefunded)}</ButtonBase>
      {breakdown==='' && <ButtonBase sx={{color:'primary.main',typography:'body2'}} onClick={()=>setFilters({kind:'DISBURSED'})}>− {vi?'Chi kiểm định viên ':'Payouts '}{money(s.paidInspectorPayout)}</ButtonBase>}
      <Typography variant="body2" sx={{fontWeight:600}}>= {money(s.netPlatformInflow-(breakdown===''?s.paidInspectorPayout:0))}</Typography>
    </Stack>}
    {!filtered && <Stack direction="row" sx={{alignItems:'center',flexWrap:'wrap',gap:2}}>
      <ButtonBase onClick={openPayouts} sx={{color:'primary.main',typography:'body2'}}>{vi?'Còn phải chi ':'Outstanding '}{money(s.pendingInspectorPayout)} ›</ButtonBase>
      <ButtonBase onClick={()=>setFilters({kind:'REFUND'})} sx={{color:'primary.main',typography:'body2'}}>{vi?'Đã hoàn ':'Refunded '}{money(s.totalRefunded)} ›</ButtonBase>
      {!!s.unrecoveredAdvanceTotal && <Typography variant="body2" color="text.secondary">{vi?'Ứng chưa bù ':'Unrecovered advances '}{money(s.unrecoveredAdvanceTotal)} · <ButtonBase onClick={()=>setFilters({kind:'ADVANCE'})} sx={{color:'primary.main',typography:'body2'}}>{vi?'Xem tất cả khoản ứng':'All advances'} ›</ButtonBase></Typography>}
    </Stack>}
  </Stack>;
}
