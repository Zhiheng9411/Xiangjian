import type { Metadata } from 'next';
import { getKitchens } from '../../lib/catalog';
import { filterKitchens,readFilters,type Search } from '../../lib/visitor';
import { Results } from '../ui';
import { Shell } from '../shell';
export const metadata: Metadata = { title: '找厨房', alternates: {canonical: '/kitchens'} };
export default async function Kitchens({searchParams}:{searchParams:Promise<Search>}) {
  const state = readFilters(await searchParams);
  const all = await getKitchens();
  return <Shell current="find"><Results scope="find" areas={[...new Set(all.map(k=>k.area))]} state={state}
    items={filterKitchens(all,state)} /></Shell>;
}
