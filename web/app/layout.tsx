import './visitor.css';
import './visitor-additions.css';
import './mobile.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { indexEnabled,siteUrl } from '../lib/site-url';
import { Favorites } from './favorites-provider';
import { fixtureMode } from '../lib/server/fixture-mode.mjs';
export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: '乡间一餐', template: '%s｜乡间一餐' },
  description: '到成都周边的人家做客，跟主人备菜、做饭、坐一桌。',
  robots: { index:indexEnabled(), follow:indexEnabled() }
};
export const viewport: Viewport = { themeColor: '#f4f5f7', viewportFit: 'cover' };
export default function Layout({children}: {children: ReactNode}) {
  return <html lang="zh-CN"><body><Favorites>{fixtureMode() && <p className="fixture-notice">四川测试版 · 六家为样例，资料与预约仅存这台电脑的测试库</p>}{children}</Favorites></body></html>;
}
