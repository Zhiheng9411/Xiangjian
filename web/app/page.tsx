import Link from 'next/link';
import { getKitchens } from '../lib/catalog';
import { Cards, Picture } from './ui';
import { Shell } from './shell';
export default async function Home() {
  return <Shell current="home">
    <section className="hero" aria-labelledby="page-title"><div className="hero-copy">
      <h1 id="page-title">到乡间吃顿家常饭</h1>
      <p>去一户人家，跟主人备菜、做饭、坐一桌。</p>
      <Link className="button button-hero" href="/kitchens">找一家厨房</Link>
    </div><Picture id="17" alt="露天灶台上翻炒的家常菜，图片参考" eager/></section>
    <section aria-labelledby="home-kitchens">
      <div className="section-heading"><h2 id="home-kitchens">先看看这几家</h2>
      <Link className="text-link" href="/kitchens">查看全部厨房</Link></div>
      <Cards items={(await getKitchens()).slice(0,3)} scope="find" />
    </section>
  </Shell>;
}
