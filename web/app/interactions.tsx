'use client';
import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import credits from '../lib/generated/credits.json';
import {experienceModes,photoKinds,supportsMode} from '../lib/experience';
import {photo, price, rating, type Kitchen} from '../lib/visitor';

const key = 'xiangjian-visitor-favorites-v1';
const FavoriteContext=createContext({saved:new Set<string>(),ready:false,toggle:(_id:string)=>{}});
export function useFavorites() { return useContext(FavoriteContext); }
export function Favorites({children}:{children:ReactNode}) {
  const [saved,setSaved]=useState(new Set<string>());
  const [ready,setReady]=useState(false);
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    const sync=()=>{
      try {
        const value=JSON.parse(localStorage.getItem(key)||'[]');
        setSaved(new Set(Array.isArray(value) ? value.filter(id=>typeof id==='string') : []));
      } catch { setSaved(new Set()); }
    };
    sync();setReady(true);
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[]);
  function toggle(id:string) {
    const next=new Set(saved);
    const exists=next.delete(id);
    if (!exists) next.add(id);
    setSaved(next);
    try { localStorage.setItem(key,JSON.stringify([...next])); } catch {}
    setNotice(exists?'已取消收藏':'已收藏');
  }
  return <FavoriteContext.Provider value={{saved,ready,toggle}}>
    {children}<div className="sr-only" role="status">{notice}</div>
  </FavoriteContext.Provider>;
}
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
const localDate = () => new Intl.DateTimeFormat('sv-SE',{ timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit' }).format(new Date());
export function Booking({item}:{item:Kitchen}) {
  const [min,setMin]=useState('');
  const [summary,setSummary]=useState('');
  const [invalid,setInvalid]=useState(false);
  useEffect(()=>{setMin(localDate());},[]);
  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    const date=String(data.get('date')||'');
    const party=Number(data.get('party'));
    const mode=data.get('mode');
    if (!supportsMode(item.modes,mode)) {setSummary('请选择这家厨房支持的体验方式。');return;}
    const bad=!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<localDate()||!Number.isInteger(party)||party<1||party>6;
    setInvalid(bad);
    setSummary(bad?'请选择今天或之后的到访日期，以及 1 至 6 位人数。':date+' · '+party+' 位 · '+experienceModes[mode]+'。仅为模拟，未提交预约或收款。');
    if(bad) e.currentTarget.querySelector('input')?.focus();
  }
  return <aside className="booking" aria-label="预约"><p className="booking-price"><strong>{price(item)}</strong> <span className="muted">/ {item.unit} · 参考价</span></p>
    <form onSubmit={submit} noValidate><div className="booking-fields">
      <label>到访日期<input name="date" type="date" min={min||undefined} aria-invalid={invalid} aria-describedby="booking-result" required/></label>
      <label>人数<select name="party" defaultValue="2">{[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n} 位</option>)}</select></label>
    </div>
    {item.modes.length>1?<label className="booking-mode">体验方式<select name="mode" defaultValue={item.modes[0]}>
      {item.modes.map(m=><option key={m} value={m}>{experienceModes[m]}</option>)}
    </select></label>:item.modes.length===1?<div className="booking-mode">
      <input type="hidden" name="mode" value={item.modes[0]}/><span className="muted">体验方式：</span><b>{experienceModes[item.modes[0]]}</b>
    </div>:<p className="booking-mode muted">体验方式待确认</p>}
    <button className="button button-primary" disabled={!item.modes.length}>模拟预约</button>
    <p className="booking-result" id="booking-result" role="status" hidden={!summary}>{summary}</p></form>
    <FavoriteButton id={item.id} title={item.title} expanded/>
    <div className="booking-photos"><h2>查看家庭厨房 · 5 类图片</h2><ul>
      {photoKinds.map(({id,label})=><li key={id}><a className={item.categoryPhotos?.[id]?'':'muted'}
          aria-label={item.categoryPhotos?.[id]?label:label+'，待补照片'} href={'#photo-'+id}>{label}</a></li>)}
    </ul></div>
  </aside>;
}
export function Reviews({item}:{item:Kitchen}) {
  const [sort,setSort]=useState('recent');
  const all=[...(item.reviews||[])];
  const meta=rating(item);
  if(sort==='score') all.sort((a,b)=>b.score-a.score);
  return <section className="detail-section" id="reviews" tabIndex={-1}><div className="reviews-head">
    <div><h2>去过的人怎么说</h2><span className="rating">{meta.score&&<b>★ {meta.score}</b>}{meta.label}</span></div>
    {all.length>1&&<label>评价排序<select value={sort} onChange={e=>setSort(e.target.value)}>
      <option value="recent">最近发布</option><option value="score">评分从高到低</option>
    </select></label>}</div>
    {all.length ? all.map(r=><article className="review" key={r.name}>
      <div className="review-title"><strong>{r.name} <span className="muted">· 示例评价</span></strong>
      <span className="rating">★ {r.score}</span></div><p>{r.note}</p>
    </article>) : <p className="muted">{item.count?'有到访评价，当前未展示评价内容。':'目前还没有游客评价。'}</p>}
  </section>;
}
