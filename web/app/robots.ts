import type { MetadataRoute } from 'next';
// Demo catalogue: do not advertise indexable URLs. A real catalogue will replace this policy.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
