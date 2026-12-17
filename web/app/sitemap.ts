import type { MetadataRoute } from 'next';
import { getKitchens } from '../lib/catalog';
import { indexEnabled,siteUrl } from '../lib/site-url';
import { detailPath } from '../lib/visitor';
export const dynamic='force-dynamic';
export default async function sitemap():Promise<MetadataRoute.Sitemap> {
  if(!indexEnabled())return [];
  const kitchens=await getKitchens();
  return [
    {url:new URL('/',siteUrl()).href},
    {url:new URL('/kitchens',siteUrl()).href},
    ...kitchens.filter(k=>!k.demo).map(k=>({url:new URL(detailPath(k.slug||k.id),siteUrl()).href,lastModified:k.updatedAt})),
  ];
}
