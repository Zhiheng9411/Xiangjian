'use client';
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
const key='xiangjian-visitor-favorites-v1';
const ctx=createContext({saved:new Set<string>(),ready:false,toggle:(_id:string)=>{}});
export const useFavorites=()=>useContext(ctx);
function readLocal(){
  try{
    const val=JSON.parse(localStorage.getItem(key)||'[]');
    return new Set<string>(Array.isArray(val)?val.filter(id=>typeof id==='string'):[]);
  }catch{return new Set<string>();}
}
export function Favorites({children}:{children:ReactNode}){
  const [saved,setSaved]=useState(new Set<string>());
  const [ready,setReady]=useState(false);
  const [message,setMessage]=useState('');
  const isRemote=useRef(false),busy=useRef(false);
  useEffect(()=>{
    let active=true;
    const sync=async()=>{
      try{
        const response=await fetch('/api/favorites',{cache:'no-store'});
        if(!response.ok)throw Error('read');
        const result=await response.json();
        if(active){
          isRemote.current=!!result.authenticated;
          setSaved(isRemote.current?new Set(result.ids):readLocal());
          setReady(true);
        }
      }catch{if(active){setReady(true);setSaved(isRemote.current?new Set():readLocal());setMessage('暂时无法同步账号收藏。');}}
    };
    const storage=(event:StorageEvent)=>{if(event.key===key&&!isRemote.current)setSaved(readLocal());};
    void sync();window.addEventListener('storage',storage);
    // Signing out or in may change the cookie without replacing this layout.
    window.addEventListener('focus',sync);
    return ()=>{active=false;window.removeEventListener('storage',storage);window.removeEventListener('focus',sync);};
  },[]);
  async function toggle(id:string){
    if(busy.current)return;
    busy.current=true;
    const shouldSave=!saved.has(id);
    try{
      if(isRemote.current){
        const response=await fetch('/api/favorites',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,saved:shouldSave})});
        if(!response.ok)throw Error('write');
        setSaved(new Set((await response.json()).ids));
      }else{
        const next=new Set(saved);
        if(shouldSave)next.add(id);else next.delete(id);
        localStorage.setItem(key,JSON.stringify([...next]));
        setSaved(next);
      }
      setMessage(shouldSave?'已收藏':'已取消收藏');
    }catch{setMessage('收藏未保存，请重试。');}
    finally{busy.current=false;}
  }
  return <ctx.Provider value={{saved,ready,toggle}}>{children}<div role="status" className="sr-only">{message}</div></ctx.Provider>;
}
