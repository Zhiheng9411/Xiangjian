import type { MetadataRoute } from 'next';
import { indexEnabled,siteUrl } from '../lib/site-url';
export const dynamic='force-dynamic';
export default function robots(): MetadataRoute.Robots {
  return indexEnabled()
    ? {rules:{userAgent:'*',allow:['/','/api/media/'],disallow:['/host','/admin','/account','/trips','/inbox','/saved','/api/']},sitemap:new URL('/sitemap.xml',siteUrl()).href}
    : {rules:{userAgent:'*',disallow:['/','/api/media/']}};
}
