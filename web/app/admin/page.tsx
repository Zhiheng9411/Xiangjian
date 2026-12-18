import type { Metadata } from 'next';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {Shell} from '../shell';
import {HostForm,type ManagedKitchen} from '../host/host-form';
import {getActor} from '../../lib/server/auth.mjs';
import {listKitchens} from '../../lib/server/owner.mjs';
export const metadata:Metadata={title:'管理员工作台',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function AdminPage(){
  const actor=await getActor();
  if(actor?.role!=='admin')notFound();
  const kitchens=await listKitchens(actor,true) as ManagedKitchen[];
  return <Shell current="host"><div className="host-page"><h1>管理员工作台</h1>
    <p className="muted">代录厨房、审核五类照片、配置体验方式或发出认领邀请。</p>
    <p><Link className="text-link" href="/trips?view=host">管理档期与预约 →</Link> · <Link className="text-link" href="/admin/reviews">评价管理 →</Link> · <Link className="text-link" href="/admin/stats">平台统计 →</Link> · <Link className="text-link" href="/host/stats?scope=admin">接待总览 →</Link></p>
    <HostForm initial={kitchens} admin/>
  </div></Shell>;
}
