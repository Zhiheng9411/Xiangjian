'use client';
import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { photoKinds, type PhotoKind } from '../../../lib/experience';
import type { Kitchen } from '../../../lib/visitor';
import { gallerySrc } from './gallery-source';
type SwipeOrigin = { id:number; x:number; y:number };
function beginSwipe(origin:{current:SwipeOrigin|null},e:PointerEvent<HTMLElement>) {
  if(e.pointerType==='touch'&&e.isPrimary) origin.current={id:e.pointerId,x:e.clientX,y:e.clientY};
}
function endSwipe(origin:{current:SwipeOrigin|null},e:PointerEvent<HTMLElement>) {
  const start=origin.current;
  origin.current=null;
  if(!start||start.id!==e.pointerId) return 0;
  const dx=e.clientX-start.x, dy=e.clientY-start.y;
  return Math.abs(dx)>=38&&Math.abs(dx)>Math.abs(dy)*1.5?(dx<0?1:-1):0;
}
type PhotoView = 'cover' | PhotoKind;

export function PhotoTypes({item}:{item:Kitchen}) {
  const [selection,setSelection]=useState<PhotoView>('cover');
  const [dialogIndex,setDialogIndex]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const opener=useRef<HTMLElement|null>(null);
  const stageTouch=useRef<SwipeOrigin|null>(null);
  const modalTouch=useRef<SwipeOrigin|null>(null);
  const ignoreStageClick=useRef(0);
  const [failed,setFailed]=useState<string[]>([]);
  function imageFailed(image:string) { setFailed(old=>old.includes(image)?old:[...old,image]); }
  const labelId=useId();
  const cover=item.photos[0] || photoKinds.map(p=>item.categoryPhotos?.[p.id]).find(Boolean);
  const category=photoKinds.find(p=>p.id===selection);
  const source=selection==='cover'?cover:item.categoryPhotos?.[selection];
  const title=category?.label || '封面';
  const frames=useMemo(()=>{
    const loaded=new Map<string,string>();
    for(const {id,label} of photoKinds) {
      const image=item.categoryPhotos?.[id];
      if(image&&!loaded.has(image)) loaded.set(image,label);
    }
    for(const image of item.photos) if(!loaded.has(image)) loaded.set(image,image===cover?'封面':'更多照片');
    return [...loaded].map(([src,label])=>({src,label}));
  },[cover,item.categoryPhotos,item.photos]);
  const frame=frames[dialogIndex];
  useEffect(()=>{
    function readHash() {
      const match=photoKinds.find(({id})=>window.location.hash==='#photo-'+id);
      if(match) setSelection(match.id);
      if(window.location.hash==='#photo-cover') setSelection('cover');
    }
    readHash();
    window.addEventListener('hashchange',readHash);
    return ()=>window.removeEventListener('hashchange',readHash);
  },[]);
  function select(view:PhotoView) {
    setSelection(view);
    // Keep same-page links from the reservation card predictable, without adding a history entry.
    window.history.replaceState(window.history.state,'','#photo-'+view);
  }
  function openAt(image:string|undefined,trigger:HTMLElement) {
    if(!frames.length) return;
    const index=frames.findIndex(f=>f.src===image);
    opener.current=trigger;
    setDialogIndex(Math.max(index,0));
    dialog.current?.showModal();
  }
  const step=(delta:number)=>setDialogIndex(i=>(i+frames.length+delta)%frames.length);

  return <section className="detail-gallery" aria-labelledby={labelId}>
    <div className="detail-gallery-toolbar">
      <h2 id={labelId}>家庭厨房照片</h2>
      {!!frames.length&&<button type="button" className="button button-small" onClick={e=>openAt(source,e.currentTarget)}>查看全部照片</button>}
    </div>
    <div className="detail-gallery-stage" aria-live="polite" aria-atomic="true"
      onPointerDown={e=>beginSwipe(stageTouch,e)}
      onPointerCancel={()=>{stageTouch.current=null;}}
      onPointerUp={e=>{
        const delta=endSwipe(stageTouch,e);
        if(delta) {
          ignoreStageClick.current=Date.now()+350;
          const views:PhotoView[]=['cover',...photoKinds.map(p=>p.id)];
          select(views[(views.indexOf(selection)+delta+views.length)%views.length]);
        }
      }}>
      {source&&!failed.includes(source)?<button className="detail-cover" type="button" onClick={e=>{if(Date.now()>ignoreStageClick.current)openAt(source,e.currentTarget);}} aria-label={'放大'+title+'照片'}>
        <img src={gallerySrc(source)} alt={item.title+' · '+title} width={800} height={540} fetchPriority={selection==='cover'?'high':'auto'} onError={()=>imageFailed(source)}/>
        <span className="photo-more">{title}</span>
      </button>:<div className="detail-cover detail-cover-empty">
        <strong>{source?'照片暂时无法加载':title+'照片待补'}</strong><span>{source?'可切换类别继续查看':category?.hint||'暂未提供照片'}</span>
      </div>}
    </div>
    <div className="detail-gallery-categories" role="group" aria-label="选择照片类型">
      <button id="photo-cover" className="button button-small" type="button"
        aria-pressed={selection==='cover'} onClick={()=>select('cover')}>封面</button>
      {photoKinds.map(({id,label})=><button id={'photo-'+id} key={id} className="button button-small" type="button"
        aria-pressed={selection===id} onClick={()=>select(id)}>
        {label}{!item.categoryPhotos?.[id]&&<span className="detail-category-missing">待补</span>}
      </button>)}
    </div>
    <dialog ref={dialog} aria-labelledby={labelId+'-dialog'} onClose={()=>opener.current?.focus()}
      onKeyDown={e=>{if(frames.length>1&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();step(e.key==='ArrowRight'?1:-1);}}}>
      {frame&&<><div className="dialog-heading"><h2 id={labelId+'-dialog'}>厨房相册 · {frame.label}</h2>
      <button className="button button-small" type="button" onClick={()=>dialog.current?.close()}>关闭</button></div>
      <figure className="gallery-frame"
        onPointerDown={e=>beginSwipe(modalTouch,e)} onPointerCancel={()=>{modalTouch.current=null;}}
        onPointerUp={e=>{const delta=endSwipe(modalTouch,e);if(delta&&frames.length>1)step(delta);}}>
        {failed.includes(frame.src)
          ? <div className="detail-cover detail-cover-empty">照片暂时无法加载，可查看下一张。</div>
          : <img src={gallerySrc(frame.src)} alt={item.title+' · '+frame.label} loading="lazy" onError={()=>imageFailed(frame.src)}/>}
      </figure>
      <div className="gallery-controls">
        <button className="button" type="button" onClick={()=>step(-1)} disabled={frames.length<2}>上一张</button>
        <span aria-live="polite">{dialogIndex+1} / {frames.length}</span>
        <button className="button" type="button" onClick={()=>step(1)} disabled={frames.length<2}>下一张</button>
      </div></>}
    </dialog>
  </section>;
}
