'use client';
import Link from 'next/link';
import {useState,type FormEvent} from 'react';
type Actor={id:string;email:string;displayName:string;role:string};
type Intent='find'|'host'|'';
type Action='login'|'register'|'logout';

export function AccountForm({actor,nextPath,hasExplicitNext,hasKitchen}:{
 actor:Actor|null;nextPath:string;hasExplicitNext:boolean;hasKitchen:boolean
}){
 const [mode,setMode]=useState<'login'|'register'>('login');
 const [intent,setIntent]=useState<Intent>('');
 const [pending,setPending]=useState(false);
 const [error,setError]=useState('');
 async function act(kind:Action,data?:{email:string;password:string;displayName?:string}){
   setPending(true);setError('');
   try {
     const res=await fetch('/api/auth/'+kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data||{})});
     const value=await res.json().catch(()=>null);
     if(!res.ok) {
       setError(value?.error||value?.message||'暂时无法完成，请稍后再试。');setPending(false);return;
     }
     const afterRegister=!hasExplicitNext && kind==='register'
       ? intent==='host'?'/host':intent==='find'?'/kitchens':nextPath
       : nextPath;
     window.location.assign(kind==='logout'?'/account':afterRegister);
   } catch { setError('连接失败，请重试。');setPending(false); }
 }
 function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault();
   if(pending) return;
   const fields=new FormData(e.currentTarget);
   const payload={email:String(fields.get('email')??''),password:String(fields.get('password')??'')};
   // Intent is for navigating after signup, never for creating permissions.
   void act(mode,mode==='register'?{...payload,displayName:String(fields.get('displayName')??'')}:payload);
 }
 return <section className="account-card" aria-label={actor?'账户信息':'登录和注册'}>
   {actor?<>
     <div className="account-welcome"><div>
       <p>你好，<strong>{actor.displayName}</strong></p><p className="muted">{actor.email}</p>
     </div>
       <button type="button" className="button button-small" disabled={pending} onClick={()=>void act('logout')}>{pending?'正在退出…':'退出登录'}</button>
     </div>
     {hasExplicitNext&&<div className="account-actions"><Link className="button button-primary" href={nextPath}>继续上一步</Link></div>}
     <nav className="account-sections" aria-label="账户入口">
       <section aria-labelledby="account-visits"><h2 id="account-visits">做客</h2>
         <Link className="button" href="/trips">我的预约</Link>
         <Link className="button" href="/saved">我的收藏</Link>
       </section>
       <section aria-labelledby="account-kitchens"><h2 id="account-kitchens">厨房</h2>
         <Link className="button" href="/host">{hasKitchen?'管理厨房':'开放我的厨房'}</Link>
         {actor.role==='admin'&&<Link className="button" href="/admin">管理员工作台</Link>}
       </section>
     </nav>
   </>:<>
     <div className="account-actions" aria-label="账户操作">
       <button type="button" className={'button'+(mode==='login'?' button-primary':'')} aria-pressed={mode==='login'} disabled={pending} onClick={()=>{setMode('login');setError('');}}>登录</button>
       <button type="button" className={'button'+(mode==='register'?' button-primary':'')} aria-pressed={mode==='register'} disabled={pending} onClick={()=>{setMode('register');setError('');}}>注册</button>
     </div>
     <form key={mode} className="account-form" onSubmit={submit}>
       {mode==='register'&&<label>昵称<input type="text" name="displayName" autoComplete="nickname" required maxLength={45} disabled={pending}/></label>}
       <label>邮箱<input type="email" name="email" autoComplete="username" required maxLength={254} disabled={pending}/></label>
       <label>密码<input type="password" name="password" autoComplete={mode==='register'?'new-password':'current-password'} minLength={mode==='register'?12:undefined} maxLength={200} required disabled={pending}/></label>
       {mode==='register'&&<>
         <p className="muted">至少 12 个字符。邮箱用于登录，这一版不会发送邮件。</p>
         {!hasExplicitNext&&<fieldset className="account-intent" disabled={pending}>
           <legend>注册后先去哪里（可选）</legend>
           <label><input type="radio" name="account-start" checked={intent==='find'} onChange={()=>setIntent('find')}/>找厨房</label>
           <label><input type="radio" name="account-start" checked={intent==='host'} onChange={()=>setIntent('host')}/>开放厨房</label>
           <label><input type="radio" name="account-start" checked={intent===''} onChange={()=>setIntent('')}/>暂不选择</label>
         </fieldset>}
       </>}
       <button className="button button-primary" type="submit" disabled={pending}>{pending?'处理中…':mode==='login'?'登录账户':'创建账户'}</button>
     </form>
   </>}
   {error&&<p className="account-error" role="alert">{error}</p>}
 </section>;
}
