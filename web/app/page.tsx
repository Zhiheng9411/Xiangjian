import Link from 'next/link';
import { getKitchens } from '../lib/catalog';
import { Cards } from './ui';
import { Shell } from './shell';
import './home-hero.css';
export const dynamic='force-dynamic';
export default async function Home() {
  const kitchens=(await getKitchens()).slice(0,3);
  return <Shell current="home">
    <section className="hero home-hero" data-design="daylight-refined" aria-labelledby="page-title"><div className="hero-copy">
      <h1 id="page-title"><span>到乡间</span><span>吃顿家常饭</span></h1>
      <p>去一户人家，跟主人备菜、做饭、坐一桌。</p>
      <div className="hero-entries" aria-label="选择参与方式">
        <Link className="button button-hero" href="/kitchens">找一家厨房</Link>
        <Link className="button button-hero-host" href="/host">开放我的厨房</Link>
      </div>
    </div><img className="hero-illustration" src="/editorial/sichuan-welcome.svg" width={1050} height={670} fetchPriority="high" alt="插画：四川乡间人家的门敞开，主人笑着把菜递给来客，窗外是明亮的田野。"/></section>
    <section aria-labelledby="home-kitchens">
      <div className="section-heading"><h2 id="home-kitchens">先看看这几家</h2>
      <Link className="text-link" href="/kitchens">查看全部厨房</Link></div>
      {kitchens.length?<Cards items={kitchens} scope="find" />:<p className="muted">还没有审核上线的厨房。</p>}
    </section>
  </Shell>;
}
