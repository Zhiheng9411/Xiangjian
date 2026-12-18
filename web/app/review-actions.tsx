'use client';
import {useState,type FormEvent} from 'react';
import {readJson} from './trips/labels';
export function ReviewActions({id,reply,canManage}:{id?:string;reply?:string;canManage:boolean}){
  const [displayReply,setDisplayReply]=useState(reply||'');
  const [mode,setMode]=useState<'reply'|'report'|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [locked,setLocked]=useState(false);
  const [reported,setReported]=useState(false);
  function choose(next:'reply'|'report'){
    setMode(current=>current===next?null:next);setNotice('');setError('');
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!id||!mode||busy)return;
    setBusy(true);setError('');setNotice('');
    try{
      const note=new FormData(event.currentTarget).get('note');
      const response=await fetch('/api/review-moderation',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:mode,reviewId:id,note})});
      if(response.status===403&&mode==='reply'){setLocked(true);setMode(null);}
      const result=await readJson(response);
      if(mode==='reply'){setDisplayReply(result.reply);setNotice('回复已发布。');}
      else {setReported(true);setNotice('已提交给管理员，举报理由不会公开。');}
      setMode(null);
    }catch(e){setError(e instanceof Error?e.message:'操作未完成。');}
    finally{setBusy(false);}
  }
  return <>
    {displayReply&&<p className="muted"><strong>主人回复：</strong>{displayReply}</p>}
    {canManage&&id&&<div>
      <div className="host-actions">
        {!locked&&<button className="button button-small" type="button" disabled={busy} aria-expanded={mode==='reply'} onClick={()=>choose('reply')}>{displayReply?'编辑回复':'回复'}</button>}
        {!reported&&<button className="button button-small" type="button" disabled={busy} aria-expanded={mode==='report'} onClick={()=>choose('report')}>举报</button>}
      </div>
      {mode&&<form className="host-form" key={mode} onSubmit={submit}>
        <label>{mode==='reply'?'公开回复':'举报理由（仅管理员可见）'}
          <textarea required name="note" rows={2} maxLength={mode==='reply'?600:400} defaultValue={mode==='reply'?displayReply:''}/>
        </label>
        <button className="button button-primary" type="submit" disabled={busy}>{mode==='reply'?'发布回复':'提交举报'}</button>
      </form>}
      {notice&&<p role="status" className="booking-result">{notice}</p>}
      {error&&<p role="alert" className="booking-result">{error}</p>}
    </div>}
  </>;
}
