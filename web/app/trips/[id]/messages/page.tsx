import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getActor} from '../../../../lib/server/auth.mjs';
import {readBookingMessages} from '../../../../lib/server/booking-messages.mjs';
import {HttpError} from '../../../../lib/server/http.mjs';
import {Shell} from '../../../shell';
import {MessageThread} from './thread';
export const dynamic='force-dynamic';
export const metadata={title:'预约消息',robots:{index:false,follow:false}};

export default async function BookingMessagesPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{view?:string}>}){
  const {id}=await params;
  const host=(await searchParams).view==='host';
  const actor=await getActor();
  if(!actor)redirect('/account?next='+encodeURIComponent('/trips/'+encodeURIComponent(id)+'/messages'));
  let initial;
  try {initial=await readBookingMessages(actor,id);}
  catch(error){if(error instanceof HttpError&&[400,404].includes(error.status))notFound();throw error;}
  return <Shell current={host?'host':'trips'}><div className="host-page">
    <p><Link className="text-link" href={host?'/trips?view=host':'/trips'}>{host?'← 返回接待预约':'← 返回我的预约'}</Link></p>
    <h1>预约消息</h1>
    <p className="muted">{initial.title} · 只有这次预约的游客和该厨房的主人可见。</p>
    <MessageThread initial={initial}/>
  </div></Shell>;
}
