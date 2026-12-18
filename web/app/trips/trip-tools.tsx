'use client';
import Link from 'next/link';
import {useEffect,useState,type FormEvent} from 'react';
import {experienceModes,isExperienceMode} from '../../lib/experience';
import {statuses,slotClock,readJson} from './labels';
type Trip={id:string;status:string;mode:string;party:number;price_fen:number;title:string;slug:string;date:string;start_minute:number;reviewed:boolean;selfVisit:boolean;guest?:string;canMessage?:boolean};
type Slot={id:string;kitchen_id:string;title:string;date:string;start_minute:number;capacity:number;reserved:number;active:boolean;future:boolean};
type Section='guest'|'managed'|'slots';
type Data={more:Record<Section,boolean>;guest:Trip[];managed:Trip[];kitchens:{id:string;title:string;capacity:number}[];slots:Slot[]};
const dateLocal=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

export function TripTools({host}:{host:boolean}){
  const [data,setData]=useState<Data|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [minDate,setMinDate]=useState('');
  const [kitchen,setKitchen]=useState('');
  const [pages,setPages]=useState({guest:1,managed:1,slots:1});
  async function load(target=pages){
    const params=new URLSearchParams(Object.entries(target).map(([key,n])=>[key,String(n)]));
    const next:Data=await readJson(await fetch('/api/bookings?'+params,{cache:'no-store'}));
    setPages(target);
    setData(next);setKitchen(current=>next.kitchens.some(k=>k.id===current)?current:next.kitchens[0]?.id||'');
  }
  useEffect(()=>{setMinDate(dateLocal());void load().catch(e=>setError(e.message));},[]);
  async function turn(key:Section,delta:number){
    setBusy(true);setNotice('');setError('');
    try{await load({...pages,[key]:pages[key]+delta});}
    catch(e){setError(e instanceof Error?e.message:'无法翻页，请重试。');}
    finally{setBusy(false);}
  }
  function pager(key:Section,label:string){
    if(!data||(!data.more[key]&&pages[key]===1))return null;
    return <nav className="host-actions" aria-label={label+'分页'}>
      <button className="button button-small" disabled={busy||pages[key]===1} onClick={()=>void turn(key,-1)}>上一页</button>
      <span>第 {pages[key]} 页</span>
      <button className="button button-small" disabled={busy||!data.more[key]} onClick={()=>void turn(key,1)}>下一页</button>
    </nav>;
  }
  async function change(path:string,method:string,body:unknown,message:string){
    if(busy)return;
    setNotice('');setError('');setBusy(true);
    try{
      await readJson(await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
      setNotice(message);
      await load();
    }catch(e){setError(e instanceof Error?e.message:'暂时不能完成操作。');}
    finally{setBusy(false);}
  }
  function addSlot(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const data=new FormData(e.currentTarget);
    const [hour,minute]=String(data.get('time')).split(':').map(Number);
    void change('slots','POST',{kitchenId:data.get('kitchen'),date:data.get('date'),minute:hour*60+minute,capacity:Number(data.get('capacity'))},'档期已开放。');
  }
  function review(e:FormEvent<HTMLFormElement>,bookingId:string){
    e.preventDefault();const data=new FormData(e.currentTarget);
    void change('reviews','POST',{bookingId,score:Number(data.get('score')),note:data.get('note')},'评价已发布。');
  }
  function action(trip:Trip,status:string,label:string){
    return <button key={status} type="button" disabled={busy} className="button button-small"
      onClick={()=>void change('bookings','PATCH',{bookingId:trip.id,status},'预约状态已更新。')}>{label}</button>;
  }
  function tripCard(trip:Trip,managed:boolean){
    const mode=isExperienceMode(trip.mode)?experienceModes[trip.mode]:trip.mode;
    return <article className="review trip-record" key={trip.id}>
      <div className="review-title"><Link className="text-link" href={'/kitchens/'+encodeURIComponent(trip.slug)}>{trip.title}</Link>
        <strong className="trip-status" data-status={trip.status}>{statuses[trip.status]||trip.status}</strong></div>
      <p>{trip.date} {slotClock(trip.start_minute)} · {trip.party} 位 · {mode} · ¥{(trip.price_fen/100).toFixed(2)}</p>
      {managed&&trip.guest&&<p className="muted">游客：{trip.guest}</p>}
      <div className="trip-actions">
        {managed&&trip.status==='pending'&&[action(trip,'confirmed','确认预约'),action(trip,'rejected','不接受')]}
        {managed&&trip.status==='confirmed'&&action(trip,'completed','记录完成')}
        {((!managed&&trip.status==='pending')||trip.status==='confirmed')&&action(trip,'cancelled','取消预约')}
        {(!managed || trip.canMessage) && <Link className="button button-small" href={'/trips/'+encodeURIComponent(trip.id)+'/messages'+(managed?'?view=host':'')}>预约留言</Link>}
      </div>
      {!managed&&trip.status==='completed'&&!trip.reviewed&&!trip.selfVisit&&<form className="host-form" onSubmit={e=>review(e,trip.id)}>
        <label>评分<select defaultValue="5" name="score">{[5,4,3,2,1].map(s=><option key={s} value={s}>{s} 分</option>)}</select></label>
        <label>评价<textarea required maxLength={600} name="note" rows={2}/></label>
        <button disabled={busy} type="submit" className="button button-primary">发布到访评价</button>
      </form>}
      {!managed&&trip.reviewed&&!trip.selfVisit&&<p className="muted">已评价</p>}
    </article>;
  }
  const upcoming=(trip:Trip)=>trip.status==='pending'||trip.status==='confirmed';
  const compare=(a:Trip,b:Trip)=>a.date.localeCompare(b.date)||a.start_minute-b.start_minute;
  const guest=data?.guest||[];
  return <div className="host-form">
    {!!notice&&<p className="booking-result" role="status">{notice}</p>}
    {!!error&&<p className="booking-result" role="alert">{error}</p>}
    {!data?!error&&<p role="status">正在读取预约…</p>:<>
      {!host&&<>
        <section className="host-card trips-group"><h2>即将到访</h2>
          {guest.some(upcoming)?guest.filter(upcoming).sort(compare).map(t=>tripCard(t,false)):
            <div><p className="muted">本页没有待确认或已确认的预约。</p><Link className="button button-small" href="/kitchens">去找厨房</Link></div>}
        </section>
        <section className="host-card trips-group"><h2>历史预约</h2>
          {guest.some(t=>!upcoming(t))?guest.filter(t=>!upcoming(t)).sort((a,b)=>compare(b,a)).map(t=>tripCard(t,false)):<p className="muted">本页没有历史预约。</p>}
        </section>
        {pager('guest','我的预约')}
      </>}
      {host&&<section className="host-card trips-group"><h2>接待请求</h2>
        {data.managed.length?data.managed.map(t=>tripCard(t,true)):<p className="muted">还没有接待请求。</p>}
        {pager('managed','接待请求')}
      </section>}
      {host&&!!(data.kitchens.length||data.slots.length||pages.slots>1)&&<section className="host-card"><h2>开放档期</h2><p className="muted">关闭档期会停止接收或确认新预约，已确认的到访不会自动取消。</p>
        {!!data.kitchens.length&&<form className="host-fields" onSubmit={addSlot}>
          <label>厨房<select name="kitchen" value={kitchen} onChange={e=>setKitchen(e.target.value)}>
            {data.kitchens.map(k=><option key={k.id} value={k.id}>{k.title}</option>)}
          </select></label>
          <label>接待人数<input name="capacity" type="number" required min={1} max={data.kitchens.find(k=>k.id===kitchen)?.capacity||50}/></label>
          <label>日期<input name="date" type="date" required min={minDate||undefined}/></label>
          <label>时间（北京时间）<input name="time" type="time" required/></label>
          <button type="submit" disabled={busy} className="button button-primary">开放档期</button>
        </form>}
        <div className="host-form">{data.slots.map(s=><article className="review" key={s.id}>
          <strong>{s.title} · {s.date} {slotClock(s.start_minute)}</strong>
          <p>{!s.future?'已开始':s.active?'开放中':'已关闭'} · 已确认 {s.reserved} / {s.capacity} 位</p>
          {s.future&&<button className="button button-small" type="button" disabled={busy}
            onClick={()=>void change('slots','PATCH',{slotId:s.id,active:!s.active},'档期状态已更新。')}>{s.active?'关闭档期':'重新开放'}</button>}
        </article>)}</div>
        {pager('slots','档期')}
      </section>}
    </>}
  </div>;
}
