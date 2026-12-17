'use client';
import { useFavorites } from './interactions';
import { Results } from './ui';
import { filterKitchens,type Filters,type Kitchen } from '../lib/visitor';
export function SavedResults({all,state}:{all:Kitchen[];state:Filters}) {
  const { saved, ready } = useFavorites();
  if (!ready) return <><h1>收藏的厨房</h1><p role="status">正在读取收藏…</p></>;
  return <Results scope="saved" state={state} areas={[...new Set(all.map(k=>k.area))]}
    items={filterKitchens(all,state).filter(k=>saved.has(k.id))} noFavorites={!saved.size}/>;
}
