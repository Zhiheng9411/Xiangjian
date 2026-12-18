import type {Metadata} from 'next';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {Shell} from '../../shell';
import {getActor} from '../../../lib/server/auth.mjs';
import {platformStats} from '../../../lib/server/platform-stats.mjs';

export const metadata:Metadata={title:'平台统计 · 乡间一餐',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';

const yuan=(fen:number)=>'¥'+(fen/100).toFixed(2);

function Card({label,value,hint}:{label:string;value:string|number;hint?:string}){
  return <div className="card" style={{padding:16,minWidth:150}}>
    <div className="muted" style={{fontSize:13}}>{label}</div>
    <div style={{fontSize:26,fontWeight:700,marginTop:6}}>{value}</div>
    {hint?<div className="muted" style={{fontSize:12,marginTop:4}}>{hint}</div>:null}
  </div>;
}

export default async function AdminStatsPage(){
  const actor=await getActor();
  if(actor?.role!=='admin')notFound();
  const stats=await platformStats(actor,{});
  const b=stats.bookings;
  const p=stats.payments;
  return <Shell current="host">
    <div className="host-page">
      <h1>平台统计</h1>
      <p className="muted">统计区间：{stats.range.from} 至 {stats.range.to}。金额来自模拟支付账本，不代表真实结算或银行到账。</p>
      <p><Link className="text-link" href="/admin">← 返回管理员工作台</Link></p>

      <h2>用户与厨房</h2>
      <div style={{display:'flex',gap:12,flexWrap:'wrap',margin:'12px 0 24px'}}>
        <Card label="用户总数" value={stats.users.total} hint={`区间新增 ${stats.users.added}`}/>
        <Card label="厨房总数" value={stats.kitchens.total} hint={`区间新增 ${stats.kitchens.added}`}/>
        <Card label="已上架" value={stats.kitchens.published}/>
        <Card label="待审核" value={stats.kitchens.pending_review}/>
      </div>

      <h2>预约漏斗</h2>
      <div style={{display:'flex',gap:12,flexWrap:'wrap',margin:'12px 0 24px'}}>
        <Card label="新增预约" value={b.total}/>
        <Card label="待确认" value={b.pending}/>
        <Card label="已确认" value={b.confirmed}/>
        <Card label="已完成" value={b.completed}/>
        <Card label="已取消" value={b.cancelled}/>
        <Card label="未接受" value={b.rejected}/>
        <Card label="已过期" value={b.expired}/>
        <Card label="已付定金预约" value={b.deposit_paid_bookings} hint={yuan(b.paid_deposit_fen)}/>
      </div>

      <h2>模拟支付与佣金</h2>
      <div style={{display:'flex',gap:12,flexWrap:'wrap',margin:'12px 0 24px'}}>
        <Card label="区间收款" value={yuan(p.grossPaidFen)}/>
        <Card label="区间退款" value={yuan(p.refundedFen)} hint={`${p.refundCount} 笔`}/>
        <Card label="当前托管余额" value={yuan(p.heldFen)} hint="已收款扣除累计退款"/>
        <Card label="平台佣金" value={yuan(p.platformFeeFen)} hint="完单后按 10% 记账"/>
        <Card label="取消留存" value={yuan(p.cancellationFeeFen)}/>
        <Card label="主人可结算" value={yuan(p.ownerSettleableFen)} hint="扣除佣金后的模拟金额"/>
      </div>

      <p className="muted">完整厨房维度档期和接待数据仍可在 <Link className="text-link" href="/host/stats?scope=admin">接待总览</Link> 导出 CSV。</p>
    </div>
  </Shell>;
}
