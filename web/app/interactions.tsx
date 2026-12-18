'use client';
import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import credits from '../lib/generated/credits.json';
import {experienceModes,photoKinds,supportsMode} from '../lib/experience';
import {photo, price, rating, type Kitchen} from '../lib/visitor';
import {readJson,slotClock} from './trips/labels';
import {ReviewActions} from './review-actions';

import { useFavorites } from './favorites-provider';

export function FavoriteButton({id,title,expanded=false}:{id:string;title:string;expanded?:boolean}) {
  const {saved,ready,toggle}=useFavorites();
  const on=saved.has(id);
  return <button type="button" className={expanded?'button saved':'icon-button favorite'} disabled={!ready}
    aria-label={(on?'取消收藏':'收藏')+title} aria-pressed={on} onClick={()=>toggle(id)}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden>
      <path d="M12 20.5 4.5 13C-1 7 6 2.5 12 8c6-5.5 13-1 7.5 5L12 20.5Z"/>
    </svg>{expanded&&<span>{on?'已收藏':'收藏厨房'}</span>}
  </button>;
}
export function Credits() {
  const ref=useRef<HTMLDialogElement>(null);
  return <>
    <button className="icon-button info-button" type="button" aria-label="图片来源" onClick={()=>ref.current?.showModal()}>i</button>
    <dialog ref={ref} aria-labelledby="info-title">
      <div className="dialog-heading"><h2 id="info-title">图片来源</h2>
      <button className="button button-small" type="button" onClick={()=>ref.current?.close()}>关闭</button></div>
      <div id="info-content"><p>照片用于设计参考，价格、评价和地图均为示例。</p>
        <ul>{credits.map(([name,url,license])=><li key={name}><a href={url}>{name}</a> · <a href={license}>许可</a></li>)}</ul>
      </div>
    </dialog>
  </>;
}
export function Gallery({item}:{item:Kitchen}) {
  const ref=useRef<HTMLDialogElement>(null);
  const [index,setIndex]=useState(0);
  const count=item.photos.length;
  function step(by:number) { setIndex(i=>(i+by+count)%count); }
  return <>
    <div className="gallery" aria-label="厨房照片">{item.photos.map((id,i)=>
      <button className={'gallery-button'+(i===0?' gallery-main':'')} type="button" key={id}
        aria-label={'查看第 '+(i+1)+' 张照片'} onClick={()=>{setIndex(i);ref.current?.showModal();}}>
        <img src={photo(id)} alt={item.title+' 图片参考，第 '+(i+1)+' 张'} width="800" height="540" loading={i===0?'eager':'lazy'}/>
        {count>1&&i===count-1&&<span className="photo-more">看全部</span>}
      </button>)}</div>
    <dialog ref={ref} aria-labelledby="gallery-title" onKeyDown={e=>{
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){ e.preventDefault(); step(e.key==='ArrowRight'?1:-1); }
    }}>
      <div className="dialog-heading"><h2 id="gallery-title">厨房相册</h2>
        <button className="button button-small" onClick={()=>ref.current?.close()}>关闭</button></div>
      <figure className="gallery-frame"><img src={photo(item.photos[index])} loading="lazy" alt={item.title+'，第 '+(index+1)+' 张'}/></figure>
      <div className="gallery-controls"><button className="button" disabled={count<2} onClick={()=>step(-1)}>上一张</button>
        <span aria-live="polite">{index+1} / {count}</span>
        <button className="button" disabled={count<2} onClick={()=>step(1)}>下一张</button></div>
    </dialog>
  </>;
}
type AvailableSlot={id:string;date:string;minute:number;remaining:number};
export function Booking({item}:{item:Kitchen}) {
  const [slots,setSlots]=useState<AvailableSlot[]|null>(null);
  const [slotPage,setSlotPage]=useState(1);
  const [moreSlots,setMoreSlots]=useState(false);
  const [slotId,setSlotId]=useState('');
  const [party,setParty]=useState('');
  const [summary,setSummary]=useState('');
  const [loginUrl,setLoginUrl]=useState('');
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const request=useRef<{signature:string;id:string;done:boolean}|null>(null);
  useEffect(()=>{
    if(item.demo)return;
    const controller=new AbortController();
    setSlots(null);setSlotId('');setParty('');setFailed(false);setSummary('');
    fetch('/api/slots?kitchen='+encodeURIComponent(item.id)+'&page='+slotPage,{signal:controller.signal,cache:'no-store'})
      .then(readJson)
      .then(result=>{if(controller.signal.aborted)return;setMoreSlots(result.more);setSlots(result.slots);setFailed(false);})
      .catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[item.id,item.demo,slotPage]);
  const slot=slots?.find(value=>value.id===slotId);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(!slot||busy)return;
    const data=new FormData(e.currentTarget);
    const mode=data.get('mode');
    if (!supportsMode(item.modes,mode)) {setSummary('请选择这家厨房支持的体验方式。');return;}
    const signature=JSON.stringify([slotId,party,mode]);
    if(request.current?.signature!==signature) request.current={signature,id:crypto.randomUUID(),done:false};
    if(request.current.done) {setSummary('这个预约请求已提交，请到「预约与到访」查看。');return;}
    setBusy(true);setSummary('');setLoginUrl('');
    const sent=request.current;
    try{
      const response=await fetch('/api/bookings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        kitchenId:item.id,slotId,mode,party:Number(party),idempotencyKey:sent.id
      })});
      if(response.status===401){
        setLoginUrl('/account?next='+encodeURIComponent(window.location.pathname+window.location.search));
        setSummary('登录后才能预约。');return;
      }
      const result=await readJson(response);
      sent.done=true;
      setSummary(result.status==='pending'?'预约请求已提交，待主人确认。':'预约已存在，请查看当前状态。');
    }catch(error){setSummary(error instanceof Error?error.message:'暂时不能提交预约。');}
    finally{setBusy(false);}
  }
  return <aside className="booking" aria-label="预约">
    <p className="booking-price"><strong>{price(item)}</strong> <span className="muted">/ {item.unit} · 参考价</span></p>
    {item.demo?<p className="booking-mode muted">示例厨房，暂不接受预约。</p>
      :failed?<p className="booking-mode muted" role="status">档期暂不可读取，请稍后刷新页面。</p>
      :!slots?<p className="booking-mode muted" role="status">正在读取可预约档期…</p>
      :!slots.length?<p className="booking-mode muted">暂时没有开放档期。</p>
      :<form onSubmit={submit}><div className="booking-fields">
        <label>到访日期和时间<select name="slot" value={slotId} required disabled={busy} onChange={e=>{
          setSlotId(e.target.value);setParty('');setSummary('');
        }}><option value="">选择档期</option>
          {slots.map(value=><option key={value.id} value={value.id}>{value.date+' '+slotClock(value.minute)}</option>)}
        </select></label>
        <label>人数<select name="party" required disabled={busy||!slot} value={party} onChange={e=>{setParty(e.target.value);setSummary('');}}>
          <option value="">选择人数</option>
          {Array.from({length:slot?.remaining||0},(_,i)=><option key={i+1} value={i+1}>{i+1} 位</option>)}
        </select></label>
      </div>
      {item.modes.length>1?<label className="booking-mode">体验方式<select name="mode" disabled={busy} defaultValue={item.modes[0]}>
        {item.modes.map(m=><option key={m} value={m}>{experienceModes[m]}</option>)}
      </select></label>:item.modes.length===1?<div className="booking-mode">
        <input type="hidden" name="mode" value={item.modes[0]}/><span className="muted">体验方式：</span><b>{experienceModes[item.modes[0]]}</b>
      </div>:<p className="booking-mode muted">体验方式待确认</p>}
      <button className="button button-primary" disabled={busy||!item.modes.length||!slot||!party}>{busy?'正在提交…':'提交预约请求'}</button>
      <p className="booking-result" id="booking-result" role="status" hidden={!summary}>{summary}{loginUrl&&<> <a className="text-link" href={loginUrl}>去登录</a></>}
        {request.current?.done&&<> <a className="text-link" href="/trips">查看预约</a></>}</p>
    </form>}
    {!item.demo&&slots&&(slotPage>1||moreSlots)&&<nav className="host-actions" aria-label="可预约档期分页">
      <button type="button" className="button button-small" disabled={slotPage===1||busy} onClick={()=>setSlotPage(slotPage-1)}>上一页档期</button>
      <span>第 {slotPage} 页</span>
      <button type="button" className="button button-small" disabled={!moreSlots||busy} onClick={()=>setSlotPage(slotPage+1)}>下一页档期</button>
    </nav>}
    <FavoriteButton id={item.id} title={item.title} expanded/>
    <div className="booking-photos"><h2>家庭厨房 · 5 类图片</h2><ul>
      {photoKinds.map(({id,label})=><li key={id}><a className={item.categoryPhotos?.[id]?'':'muted'}
        aria-label={item.categoryPhotos?.[id]?label:label+'，待补照片'} href={'#photo-'+id}>{label}</a></li>)}
    </ul></div>
  </aside>;
}
export function Reviews({item}:{item:Kitchen}) {
  const [sort,setSort]=useState('recent');
  const [canManage,setCanManage]=useState(false);
  useEffect(()=>{
    if(item.demo||!item.reviews?.some(r=>r.id))return;
    const controller=new AbortController();
    fetch('/api/review-moderation?kitchen='+encodeURIComponent(item.id),{signal:controller.signal,cache:'no-store'})
      .then(readJson).then(result=>setCanManage(result.canManage===true)).catch(()=>{});
    return ()=>controller.abort();
  },[item.id,item.demo,item.reviews]);
  const all=[...(item.reviews||[])];
  const meta=rating(item);
  if(sort==='score') all.sort((a,b)=>b.score-a.score);
  return <section className="detail-section" id="reviews" tabIndex={-1}><div className="reviews-head">
    <div><h2>去过的人怎么说</h2><span className="rating">{meta.score&&<b>★ {meta.score}</b>}{meta.label}</span></div>
    {all.length>1&&<label>评价排序<select value={sort} onChange={e=>setSort(e.target.value)}>
      <option value="recent">最近发布</option><option value="score">评分从高到低</option>
    </select></label>}</div>
    {all.length ? all.map((r,i)=><article className="review" key={r.id||i}>
      <div className="review-title"><strong>{r.name} {item.demo&&<span className="muted">· 示例评价</span>}</strong>
      <span className="rating">★ {r.score}</span></div><p>{r.note}</p><ReviewActions id={r.id} reply={r.reply} canManage={canManage}/>
    </article>) : <p className="muted">{item.count?'有到访评价，当前未展示评价内容。':'目前还没有游客评价。'}</p>}
  </section>;
}
