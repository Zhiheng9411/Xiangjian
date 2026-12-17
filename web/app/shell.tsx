import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Scope } from '../lib/visitor';
import { Credits } from './interactions';
import {ShellAccount} from './shell-account';
import './shell-account.css';

const browse = [
  ['home','/','首页'], ['find','/kitchens','找厨房'], ['saved','/saved','收藏'],
] as const;
type Section = 'home'|'host'|'trips'|'account'|Scope;

export function Shell({current, children}: {current:Section;children:ReactNode}) {
  return <>
    <a className="skip" href="#main">跳转到主要内容</a>
    <header className="site-header"><div className="shell header-inner">
      <Link className="brand" aria-label="乡间一餐首页" href="/">乡间一餐</Link>
      <nav className="main-nav" aria-label="主导航">
        {browse.map(([key,href,label])=><Link key={key} aria-current={current===key?'page':undefined} href={href}>{label}</Link>)}
      </nav>
      <div className="header-actions">
        <ShellAccount current={current==="account"||current==="trips"}/>
        <Credits/>
      </div>
      <nav className="mobile-nav" aria-label="主导航">
        {browse.map(([key,href,label])=><Link key={key} aria-current={current===key?'page':undefined} href={href}>{label}</Link>)}
      </nav>
    </div></header>
    <main className="shell main" id="main" tabIndex={-1}>{children}</main>
  </>;
}
