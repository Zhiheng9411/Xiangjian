import type {Metadata} from 'next';
import Link from 'next/link';
import {Shell} from '../shell';
import {getActor} from '../../lib/server/auth.mjs';
import {NoticeList} from './notice-list';
export const metadata:Metadata={title:'预约通知',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function Inbox() {
  const actor=await getActor();
  return <Shell current="trips"><h1>预约通知</h1>{actor?<NoticeList/>:
    <p><Link href="/account?next=%2Finbox" className="text-link">登录查看通知</Link></p>}
  </Shell>;
}
