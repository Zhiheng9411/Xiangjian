'use client';
import {useEffect,useState} from 'react';
import {readJson} from '../../trips/labels';

type Row = {review_id:string;review_note:string;title:string;score:number};
type Queue = {reports:Array<Row&{id:string;reason:string}>;hidden:Row[]};
const endpoint='/api/review-moderation';
export function ReviewQueue(){
  const [queue,setQueue]=useState<Queue|null>(null);
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState('');
  const [error,setError]=useState('');
  async function load(){
    setQueue(await readJson(await fetch(endpoint,{cache:'no-store'})));
  }
  useEffect(()=>{void load().catch(e=>setError(e.message));},[]);
  async function decide(action:'hide'|'restore'|'dismiss',id:string){
    setBusy(true);setError('');setFeedback('');
    try{
      const body=action==='dismiss'?{action,reportId:id}:{action,reviewId:id};
      await readJson(await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
      await load();setFeedback({hide:'评价已隐藏。',restore:'评价已恢复。',dismiss:'举报已处理。'}[action]);
    }catch(e){setError(e instanceof Error?e.message:'操作未完成。');}
    finally{setBusy(false);}
  }
  return <div className="host-form">
    {error&&<p role="alert" className="booking-result">{error}</p>}
    {feedback&&<p role="status">{feedback}</p>}
    {queue?<><section className="host-card"><h2>待处理举报</h2>
      {queue.reports.length?queue.reports.map(row=><article key={row.id} className="review">
        <div className="review-title"><strong>{row.title}</strong><span>{row.score} 分</span></div>
        <p>{row.review_note}</p>
        <p><strong>举报理由：</strong>{row.reason}</p>
        <div className="host-actions">
          <button className="button button-small" type="button" disabled={busy} onClick={()=>void decide('dismiss',row.id)}>驳回举报</button>
          <button className="button button-small" type="button" disabled={busy} onClick={()=>void decide('hide',row.review_id)}>隐藏评价</button>
        </div>
      </article>):<p className="muted">没有待处理的举报。</p>}
    </section><section className="host-card"><h2>已隐藏评价</h2>
      {queue.hidden.length?queue.hidden.map(row=><article key={row.review_id} className="review">
        <div className="review-title"><strong>{row.title}</strong><span>{row.score} 分</span></div>
        <p>{row.review_note}</p>
        <button className="button button-small" type="button" disabled={busy} onClick={()=>void decide('restore',row.review_id)}>恢复公开</button>
      </article>):<p className="muted">没有已隐藏的评价。</p>}
    </section></>:!error&&<p role="status">正在加载…</p>}
  </div>;
}
