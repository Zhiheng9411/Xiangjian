import Link from 'next/link';
import {getActor} from '../../lib/server/auth.mjs';
import {Shell} from '../shell';
import {TripTools} from './trip-tools';
import './trips.css';

export const dynamic='force-dynamic';
export const metadata={title:'预约',robots:{index:false,follow:false}};
export default async function Trips({searchParams}:{searchParams:Promise<{view?:string}>}){
  const {view}=await searchParams;
  const host=view==='host';
  const actor=await getActor();
  const title=host?'接待预约':'我的预约';
  const back=host?'/host':'/account';
  const next=host?'/trips?view=host':'/trips';
  return <Shell current={host?'host':'trips'}><div className="host-page trips-page">
    <header className="trips-header">
      <div>
        {actor&&<Link className="text-link trips-back" href={back}>{host?'← 我的厨房':'← 个人中心'}</Link>}
        <h1>{title}</h1>
      </div>
      {actor&&<Link className="button button-small" href="/inbox">预约通知</Link>}
    </header>
    {actor?<TripTools host={host}/>:<section className="host-card trips-signed-out">
      <h2>{host?'登录后管理接待':'登录后查看你的到访安排'}</h2>
      <Link className="button button-primary" href={'/account?next='+encodeURIComponent(next)}>登录</Link>
    </section>}
  </div></Shell>;
}
