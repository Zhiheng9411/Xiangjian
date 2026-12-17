export default {
  poweredByHeader: false,
  // This review build contains example kitchens, not verified listings.
  async headers() {
    return [{ source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }];
  }
};
