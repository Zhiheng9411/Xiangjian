'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {usePathname} from 'next/navigation';

export function ShellAccount({current}:{current:boolean}) {
  const pathname=usePathname();
  const [name,setName]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    void fetch('/api/auth/session',{cache:'no-store',signal:controller.signal})
      .then(response=>response.ok?response.json():null)
      .then(result=>setName(result?.actor?.displayName?.trim()||''))
      .catch(()=>{});
    return ()=>controller.abort();
  },[pathname]);
  return <Link className="button button-small header-account" aria-current={current?'page':undefined}
    aria-label={name?`个人中心：${name}`:'账号'} href="/account">
    {name?<><span aria-hidden="true" className="header-avatar">{Array.from(name)[0]}</span><span className="header-user-name">{name}</span></>:'账号'}
  </Link>;
}
