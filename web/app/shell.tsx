import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Scope } from '../lib/visitor';

import { Credits } from './interactions';

export function Shell({current, children}: {current:'home'|'host'|Scope;children:ReactNode}) {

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
        <Link className="button button-small" aria-current={current==="host"?"page":undefined} href="/host">开放我的厨房</Link>
        <Credits/>
      </div>
    </div></header>
    <main className="shell main" id="main" tabIndex={-1}>{children}</main>
  </>;
}
