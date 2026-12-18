'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
type Notice={id:string;event:string;is_host:boolean;read_at:string|null;created_at:string;title:string};
const guestLabels:Record<string,string>={pending:'预约请求已提交',confirmed:'主人已确认预约',rejected:'预约未被接受',expired:'预约到时未确认，已过期',cancelled:'预约已取消',completed:'到访已完成，可以评价'};
const hostLabels:Record<string,string>={...guestLabels,pending:'收到新的预约申请',confirmed:'已确认一笔预约',completed:'预约已标记完成'};
export function NoticeList() {
  const [rows,setRows]=useState<Notice[]|null>(null);
  const [error,setError]=useState('');
  const [saving,setSaving]=useState<string|null>(null);
  useEffect(()=>{
    let active=true;
    fetch('/api/notifications',{cache:'no-store'}).then(async r=>{
      if(!r.ok)throw Error('read');
      const body=await r.json();if(active)setRows(body.notifications);
    }).catch(()=>{if(active)setError('无法读取通知，请刷新重试。');});
    return ()=>{active=false;};
  },[]);
  async function mark(id:string){
    setSaving(id);setError('');
    try{
      const res=await fetch('/api/notifications',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})});
      if(!res.ok)throw Error('write');
      setRows(prev=>prev?.map(r=>r.id===id?{...r,read_at:new Date().toISOString()}:r)??[]);
    }catch{setError('没有标记为已读，请重试。');}
    finally{setSaving(null);}
  }
  return <section className="host-form" aria-label="预约动态">
    {error&&<p role="alert">{error}</p>}
    {!rows&&!error&&<p role="status">正在读取通知…</p>}
    {rows&&!rows.length&&<p className="muted">目前没有预约通知。</p>}
    {rows?.map(row=><article key={row.id} className="host-card">
      <h2>{(row.is_host?hostLabels:guestLabels)[row.event]||'预约状态更新'}</h2>
      <p>{row.title} · {new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Shanghai'}).format(new Date(row.created_at))}</p>
      <div className="host-actions"><Link className="text-link" href={row.is_host?'/trips?view=host':'/trips'}>查看预约</Link>
        {!row.read_at&&<button className="button button-small" disabled={saving!==null} onClick={()=>void mark(row.id)}>标为已读</button>}
      </div>
    </article>)}
  </section>;
}
