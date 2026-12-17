import type { Metadata } from 'next';
import Link from 'next/link';
import {Shell} from '../../shell';
import {getActor} from '../../../lib/server/auth.mjs';
import {ClaimForm} from './claim-form';
export const metadata:Metadata={title:'认领家庭厨房',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function ClaimPage({searchParams}:{searchParams:Promise<{token?:string|string[]}>}){
  const raw=(await searchParams).token;
  const token=typeof raw==='string'&&/^[A-Za-z0-9_-]{43}$/.test(raw)?raw:'';
  const actor=await getActor();
  return <Shell current="host"><div className="host-card host-page"><h1>认领家庭厨房</h1>
    {!token?<p>请打开管理员发给你的完整邀请链接。</p>
      :actor?<ClaimForm token={token} email={actor.email}/>
      :<p><Link className="button button-primary" href={'/account?next='+encodeURIComponent('/host/claim?token='+token)}>用受邀邮箱登录</Link></p>}
  </div></Shell>;
}
