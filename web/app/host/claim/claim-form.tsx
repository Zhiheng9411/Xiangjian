'use client';
import {useState} from 'react';
import Link from 'next/link';
export function ClaimForm({token,email}:{token:string;email:string}){
  const [busy,setBusy]=useState(false);
  const [done,setDone]=useState(false);
  const [error,setError]=useState('');
  async function claim(){
    setBusy(true);setError('');
    try{
      const res=await fetch('/api/owner',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'claim',token})});
      const data=await res.json();
      if(!res.ok)throw new Error(data.error||data.message||'未能认领，请重试。');
      setDone(true);
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <div className="host-form">
    {done?<p role="status">认领完成。<Link className="text-link" href="/host">进入主人端 →</Link></p>
    :<><p>确认用当前登录邮箱 {email} 认领这家厨房。</p><div><button type="button" disabled={busy} className="button button-primary" onClick={()=>void claim()}>确认认领</button></div></>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}
