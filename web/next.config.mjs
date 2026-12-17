const publicIndex=process.env.XJ_PUBLIC_INDEX==='1' && process.env.XJ_DEMO!=='1' && process.env.XJ_FIXTURE_PREVIEW!=='1' && !!process.env.DATABASE_URL && process.env.SITE_URL?.startsWith('https://');
export default {
  poweredByHeader: false,
  distDir: process.env.XJ_BUILD_DIR || '.next',
  serverExternalPackages: ['pg','@electric-sql/pglite','sharp'],
  async headers() {
    return (publicIndex ? ['/host/:path*','/account/:path*','/trips/:path*','/inbox/:path*','/admin/:path*','/saved/:path*'] : ['/:path*']).map(source=>({source,headers:[{key:'X-Robots-Tag',value:'noindex, nofollow'}]}));
  }
};
