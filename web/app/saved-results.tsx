'use client';
import {useEffect,useState} from 'react';
import {useFavorites} from './favorites-provider';
import {Results} from './ui';
import {listPath,type Filters,type Kitchen} from '../lib/visitor';
import {readJson} from './trips/labels';

type Page={items:Kitchen[];total:number};
export function SavedResults({initial,state}:{initial:Page|null;state:Filters}) {
  const {saved,ready}=useFavorites();
  const [result,setResult]=useState(initial);
  const [error,setError]=useState(false);
  useEffect(()=>{
    if(!ready)return;
    const controller=new AbortController();
    setError(false);
    const url='/api/favorites'+new URL(listPath('saved',state),window.location.origin).search;
    fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ids:[...saved]}),signal:controller.signal})
      .then(readJson).then(data=>{if(!controller.signal.aborted)setResult(data);})
      .catch(()=>{if(!controller.signal.aborted)setError(true);});
    return ()=>controller.abort();
  },[saved,ready,state]);
  if(error)return <p role="alert">暂时无法读取收藏，请刷新重试。</p>;
  if(!result)return <><h1>收藏的厨房</h1><p role="status">正在读取收藏…</p></>;
  return <Results scope="saved" state={state} {...result} noFavorites={ready&&!saved.size}/>;
}
