'use client';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {readJson} from '../../labels';

type Conversation={
  bookingId:string;title:string;canSend:boolean;
  messages:{id:string;body:string;createdAt:string;mine:boolean;name:string}[];
};
const format=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const endpoint='/api/booking-messages';

export function MessageThread({initial}:{initial:Conversation}){
  const [thread,setThread]=useState(initial);
  const [draft,setDraft]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [revoked,setRevoked]=useState(false);
  const version=useRef(0);
  const refresh=useCallback(async(signal?:AbortSignal)=>{
    const attempt=++version.current;
    const res=await fetch(endpoint+'?booking='+encodeURIComponent(initial.bookingId),{cache:'no-store',signal});
    if(signal?.aborted||attempt!==version.current)return;
    if(res.status===401||res.status===404)setRevoked(true);
    const next=await readJson(res);
    if(!signal?.aborted&&attempt===version.current)setThread(next);
  },[initial.bookingId]);
  useEffect(()=>{
    if(revoked||!thread.canSend)return;
    const controller=new AbortController();
    const timer=setInterval(()=>{
      if(document.visibilityState==='visible')void refresh(controller.signal).catch(()=>{});
    },15000);
    return ()=>{clearInterval(timer);controller.abort();};
  },[refresh,revoked,thread.canSend]);
  async function manual(){
    if(busy||revoked)return;
    setError('');setNotice('');setBusy(true);
    try {await refresh();setNotice('消息已刷新。');}
    catch(e){setError(e instanceof Error?e.message:'未能读取消息。');}
    finally{setBusy(false);}
  }
  async function send(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!draft.trim()||busy||revoked)return;
    setBusy(true);setError('');setNotice('');
    try{
      const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({bookingId:initial.bookingId,body:draft})});
      if(res.status===401||res.status===404)setRevoked(true);
      if(res.status===409)setThread(old=>({...old,canSend:false}));
      await readJson(res);
      setDraft('');setNotice('消息已发送。');
      try{await refresh();}catch{setNotice('消息已发送，可稍后刷新。');}
    }catch(e){setError(e instanceof Error?e.message:'未能发送消息。');}
    finally{setBusy(false);}
  }
  if(revoked)return <p className="booking-result" role="alert">无法继续查看这个预约会话。</p>;
  return <div className="host-form">
    <section className="host-card" aria-label="消息记录">
      <div className="reviews-head"><h2>消息记录</h2>
        <button type="button" className="button button-small" disabled={busy} onClick={()=>void manual()}>刷新消息</button>
      </div>
      {thread.messages.length===80&&<p className="muted">显示最近 80 条消息。</p>}
      <div aria-live="polite" aria-relevant="additions">
        {thread.messages.length?thread.messages.map(m=><article key={m.id} className="review">
          <div className="review-title"><strong>{m.mine?'我':m.name}</strong>
            <time className="muted" dateTime={m.createdAt}>{format.format(new Date(m.createdAt))}</time></div>
          <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{m.body}</p>
        </article>):<p className="muted">还没有消息。</p>}
      </div>
    </section>
    {thread.canSend?<form className="host-card" onSubmit={send}>
      <label>写消息<textarea required rows={4} maxLength={1000} value={draft} disabled={busy}
        onChange={e=>setDraft(e.target.value)} placeholder="可以商量怎么到访，或提醒主人有忌口。"/></label>
      <button type="submit" className="button button-primary" disabled={busy||!draft.trim()}>发送消息</button>
    </form>:<p className="muted">这条预约已结束，历史消息仍可查看。</p>}
    {notice&&<p role="status" className="booking-result">{notice}</p>}
    {error&&<p role="alert" className="booking-result">{error}</p>}
  </div>;
}
