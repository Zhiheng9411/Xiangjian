import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getKitchen } from '../../../lib/catalog';
import { provinces } from '../../../lib/provinces';
import { detailPath,listPath,readFilters,type Search } from '../../../lib/visitor';
import { Booking, Reviews } from '../../interactions';
import { Rating } from '../../ui';
import { Shell } from '../../shell';
import { Share } from './share';
import { PhotoTypes } from './photo-types';
import { gallerySrc } from './gallery-source';
type Props={params:Promise<{slug:string}>;searchParams:Promise<Search>};
export async function generateMetadata({params}:Props): Promise<Metadata> {
  const {slug}=await params;
  const item=await getKitchen(slug);
  if(!item) notFound();
  const path=detailPath(item.slug||item.id);
  const description=item.area+' · '+item.intro;
  const cover=item.photos[0] || Object.values(item.categoryPhotos||{}).find(Boolean);
  return {
    title:item.title,description,alternates:{canonical:path},
    openGraph:{title:item.title+'｜乡间一餐',description,url:path,type:'website',
      images:cover?[{url:gallerySrc(cover),alt:item.title+' 封面照片'}]:undefined}
  };
}
export default async function KitchenDetail({params,searchParams}:Props) {
  const [item,state]=await Promise.all([params.then(({slug})=>getKitchen(slug)),searchParams.then(readFilters)]);
  if(!item) notFound();
  return <Shell current={state.from}><div className="detail-head">
    <Link className="text-link" href={listPath(state.from,state)}>← {state.from==='saved'?'返回收藏':'返回厨房列表'}</Link>
    <h1>{item.title}</h1>
    <div className="detail-meta"><span className="muted">{item.demo?"成都":provinces[item.province]} · {item.area}</span>
      <a className="text-link" href="#reviews"><Rating item={item}/></a>
      <Share path={detailPath(item.slug||item.id)}/>
    </div>
  </div><div className="detail-grid">
    <PhotoTypes key={item.id} item={item}/><div className="detail-reservation" id="booking" tabIndex={-1}><Booking item={item}/></div>
    <div className="detail-content">

      <section className="detail-section"><h2>去这里能做什么</h2><p>{item.intro}</p>
        {!!item.steps.length&&<ol className="steps">{item.steps.map((step,i)=><li key={step}><span aria-hidden="true">{i+1}</span>{step}</li>)}</ol>}
      </section>
      <section className="detail-section" id="visit"><h2>到访须知</h2><div className="visit-notes">
        <p><strong>去哪里</strong>{item.demo?"成都":provinces[item.province]} · {item.area}；详细地点在确认后告知。</p>
        <p><strong>饮食提醒</strong>有忌口或过敏，请在预约前向主人确认。</p>
      </div></section>
      <Reviews item={item}/>
      <a className="text-link detail-booking-return" href="#booking">↑ 返回预约</a>
    </div>
  </div></Shell>;
}
