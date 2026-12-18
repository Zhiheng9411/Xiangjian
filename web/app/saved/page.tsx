import type { Metadata } from 'next';
import {getActor} from '../../lib/server/auth.mjs';
import { kitchenPage } from '../../lib/catalog';
import { readFilters,type Search } from '../../lib/visitor';
import { SavedResults } from '../saved-results';
import { Shell } from '../shell';
export const dynamic='force-dynamic';
export const metadata: Metadata = { title: '收藏' };
export default async function Saved({searchParams}:{searchParams:Promise<Search>}) {
  const state=readFilters(await searchParams);
  const actor=await getActor();
  const initial=actor?await kitchenPage(state,{userId:actor.id}):null;
  return <Shell current="saved"><SavedResults key={JSON.stringify(state)} initial={initial} state={state}/></Shell>;
}
