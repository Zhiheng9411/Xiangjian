import type { Metadata } from 'next';
import Link from 'next/link';
import { Shell } from '../shell';
import { HostForm, type ManagedKitchen } from './host-form';
import { getActor } from '../../lib/server/auth.mjs';
import { listKitchens } from '../../lib/server/owner.mjs';
export const metadata:Metadata={title:'开放我的厨房',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function HostPage() {
  const actor=await getActor();
  const kitchens=actor?await listKitchens(actor) as ManagedKitchen[]:[];
  const paymentEnabled=process.env.XJ_PAYMENT_ENABLED==='1';
  return <Shell current="host"><div className="host-page">
    <h1>开放我的厨房</h1>
    <p className="muted">先介绍你家平时怎么做饭，再准备五类照片。每类至少一张，资料齐全后才能送审。</p>
    {actor?<><p><Link className="text-link" href="/trips?view=host">管理档期与预约 →</Link> · <Link className="text-link" href="/host/stats">接待报表 →</Link>{actor.role==='admin'&&<>　<Link className="text-link" href="/admin">管理员工作台 →</Link></>}</p><HostForm initial={kitchens} paymentEnabled={paymentEnabled}/></>
      :<p><Link className="button button-primary" href="/account?next=/host">登录后创建厨房</Link></p>}
  </div></Shell>;
}
