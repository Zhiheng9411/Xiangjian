export function siteUrl(): URL {
  const address = process.env.SITE_URL || 'http://127.0.0.1:3000';
  const url = new URL(address);
  const isLoopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(isLoopback && url.protocol === 'http:')) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('SITE_URL must be an HTTPS origin or an HTTP loopback origin');
  }
  return url;
}
