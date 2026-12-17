import Link from 'next/link';
import {notFound} from 'next/navigation';
import {Shell} from '../../shell';
import {getActor} from '../../../lib/server/auth.mjs';
import {ReviewQueue} from './review-queue';
export const metadata={title:'评价举报审核',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function ReviewModerationPage(){
  const actor=await getActor();
  if(actor?.role!=='admin')notFound();
  return <Shell current="host"><div className="host-page">
    <p><Link className="text-link" href="/admin">← 返回管理员工作台</Link></p>
    <h1>评价举报审核</h1>
    <p className="muted">举报理由只向管理员显示。隐藏评价不会修改游客原文。</p>
    <ReviewQueue/>
  </div></Shell>;
}
