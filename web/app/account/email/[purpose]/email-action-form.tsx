'use client';
import {useEffect,useState,type FormEvent} from 'react';

export function EmailActionForm({purpose}:{purpose:'verify'|'reset'}){
 const [token,setToken]=useState('');
 const [ready,setReady]=useState(false);
 const [pending,setPending]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 useEffect(()=>{
   const fragment=window.location.hash.slice(1);
   if(/^[A-Za-z0-9_-]{43}$/.test(fragment))setToken(fragment);
   if(fragment)window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search);
   setReady(true);
 },[]);
 async function submit(event:FormEvent<HTMLFormElement>){
   event.preventDefault();
   if(!ready||pending)return;
   const fields=new FormData(event.currentTarget);
   const body=token ? {token,...(purpose==='reset'?{password:String(fields.get('password')||'')}:{})}
      : purpose==='reset'?{email:String(fields.get('email')||'')}:{};
   setPending(true);setMessage('');setError('');
   try{
     const res=await fetch('/api/auth/email/'+purpose+'/'+(token?'confirm':'request'),{
       method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
     });
     const data=await res.json();
     if(!res.ok){setError(data.error||'暂时无法完成，请稍后再试。');return;}
     setMessage(token
       ? (purpose==='reset'?'密码已更新，请重新登录。':'邮箱已确认。')
       : (purpose==='reset'?'符合条件的账户将收到重置链接。':'符合条件的账户将收到确认链接。'));
   }catch{setError('连接失败，请重试。');}
   finally{setPending(false);}
 }
 return <section className="account-card" aria-label={purpose==='verify'?'邮箱验证':'密码找回'}>
   {!message && <form className="account-form" onSubmit={submit}>
     {ready&&purpose==='reset'&&(token
       ?<label>新密码<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={200} required disabled={pending}/></label>
       :<label>邮箱<input name="email" type="email" autoComplete="email" maxLength={254} required disabled={pending}/></label>)}
     <button type="submit" className="button button-primary" disabled={!ready||pending}>{pending?'处理中…':token
       ?(purpose==='verify'?'确认邮箱':'设置新密码')
       :(purpose==='verify'?'请求确认邮件':'请求重置链接')}</button>
   </form>}
   {message&&<p role="status">{message}</p>}{error&&<p className="account-error" role="alert">{error}</p>}
 </section>;
}
