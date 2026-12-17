'use client';
import {useState} from 'react';
export function Share({path}:{path:string}) {
  const [status,setStatus]=useState('');
  const [fallback,setFallback]=useState('');
  async function copy() {
    const url=new URL(path,window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setFallback('');
      setStatus('链接已复制');
    } catch {
      setFallback(url);
      setStatus('请手动复制链接');
    }
  }
  return <><button className="button button-small" type="button" onClick={copy}>分享厨房</button>
    <span role="status" className={status?'muted':'sr-only'}>{status}</span>
    {!!fallback&&<input aria-label="分享链接" readOnly value={fallback} onFocus={e=>e.target.select()}/>}</>;
}
