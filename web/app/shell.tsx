import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Scope } from '../lib/visitor';
import { siteUrl } from '../lib/site-url';
import { Credits } from './interactions';

export function Shell({current, children}: {current:'home'|Scope;children:ReactNode}) {
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(siteUrl().hostname);
  return <>
    <a className="skip" href="#main">跳转到主要内容</a>
    <header className="site-header"><div className="shell header-inner">
      <Link className="brand" aria-label="乡间一餐首页" href="/">乡间一餐</Link>
      <nav className="main-nav" aria-label="主导航">
        <Link aria-current={current==='home'?'page':undefined} href="/">首页</Link>
        <Link aria-current={current==='find'?'page':undefined} href="/kitchens">找厨房</Link>
        <Link aria-current={current==='saved'?'page':undefined} href="/saved">收藏</Link>
      </nav>
      <div className="header-actions">
        {local && <a className="button button-small" href="http://127.0.0.1:4173/index.html#hostpanel">开放我的厨房</a>}
        <Credits/>
      </div>
    </div></header>
    <main className="shell main" id="main" tabIndex={-1}>{children}</main>
  </>;
}
