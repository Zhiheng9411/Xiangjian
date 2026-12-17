import './visitor.css';
import './visitor-additions.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { siteUrl } from '../lib/site-url';
import { Favorites } from './interactions';
export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: '乡间一餐', template: '%s｜乡间一餐' },
  description: '到成都周边的人家做客，跟主人备菜、做饭、坐一桌。',
  robots: { index: false, follow: false }
};
export const viewport: Viewport = { themeColor: '#f4f5f7' };
export default function Layout({children}: {children: ReactNode}) {
  return <html lang="zh-CN"><body><Favorites>{children}</Favorites></body></html>;
}
