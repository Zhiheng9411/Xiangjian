import type { Metadata } from 'next';
import { getKitchens } from '../../lib/catalog';
import { readFilters,type Search } from '../../lib/visitor';
import { SavedResults } from '../saved-results';
import { Shell } from '../shell';
export const dynamic='force-dynamic';
export const metadata: Metadata = { title: '收藏' };
export default async function Saved({searchParams}:{searchParams:Promise<Search>}) {
  return <Shell current="saved"><SavedResults all={await getKitchens()} state={readFilters(await searchParams)}/></Shell>;
}
