import type { Metadata } from 'next';
import { kitchenPage } from '../../lib/catalog';
import { readFilters,type Search } from '../../lib/visitor';
import { Results } from '../ui';
import { Shell } from '../shell';
export const metadata: Metadata = { title: '找厨房', alternates: {canonical: '/kitchens'} };
export default async function Kitchens({searchParams}:{searchParams:Promise<Search>}) {
  const state = readFilters(await searchParams);
  const result=await kitchenPage(state);
  return <Shell current="find"><Results scope="find" state={state}
    {...result} /></Shell>;
}
