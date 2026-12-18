import Link from 'next/link';
import {GeographicPanel} from './map-panel';
import type { CSSProperties } from 'react';
import { FavoriteButton } from './interactions';
import {provinces} from '../lib/provinces';
import {canShowDemoMap,demoPoint,type DemoMapModel} from '../lib/map-contract';
import { pageSize,detailHref, listPath, photo, price, rating, scopes, type Filters, type Kitchen, type Scope } from '../lib/visitor';

export function Picture({id,alt,className,eager=false}:{id:string;alt:string;className?:string;eager?:boolean}) {
  return <img src={photo(id)} alt={alt} className={className} width={800} height={540}
    loading={eager?'eager':'lazy'} decoding="async"/>;
}
export function Rating({item}:{item:Kitchen}) {
  const r=rating(item);
  return <span className="rating">{r.score && <><span aria-hidden="true" style={{color:'var(--red)'}}>★</span>
    <b aria-label={r.score+' 分，满分 5 分'}>{r.score}</b></>}<span className="muted">{r.label}</span></span>;
}
export function Cards({items,scope,state}:{items:Kitchen[];scope:Scope;state?:Filters}) {
  return <div className="cards">{items.map((k,i)=><article className="kitchen-card" key={k.id}>
    <Link className="card-hit" href={detailHref(k.slug||k.id,scope,state)}>
      <Picture id={k.photos[0]} alt={k.title+' 图片参考'} className="card-photo" eager={i<3}/>
      <div className="card-body"><h3>{k.title}</h3><p>{k.area} / {k.activity}</p>
        <div className="card-meta"><Rating item={k}/><span className="price">{price(k)} / {k.unit}</span></div>
        <span className="text-link album-link">查看家庭厨房 · 5 类图片 ›</span>
      </div>
    </Link>
    <FavoriteButton id={k.id} title={k.title}/>
  </article>)}</div>;
}
function DemoMap({items,scope,state}:{items:Kitchen[];scope:Scope;state:Filters}) {
  const model:DemoMapModel={kind:'demo',markers:items.flatMap(k=>{
    const point=demoPoint(k.xy[0],k.xy[1]);
    return point?[{kitchenId:k.id,label:k.area,href:detailHref(k.slug||k.id,scope,state),point}]:[];
  })};
  const byId=new Map(items.map(k=>[k.id,k]));
  return <section className="map-area" aria-label="示例厨房地图">
    <svg viewBox="0 0 620 440" preserveAspectRatio="none" aria-hidden>
      <rect width="620" height="440" fill="#eaf1f5"/>
      <path d="M0 0H235L169 145 91 202 0 337zM620 243l-133 84-48 113h181z" fill="#dbe8e9"/>
      <path d="M44-12q102 82 161 143t98 61 79 72 151 94 115 90" fill="none" stroke="#b0cbdc" strokeWidth="26"/>
      <path d="M-10 284 100 257 208 182 335 211 458 173 636 80M12 49l191 93 140-44 160 33 110-1M54 440l102-92 156-16 101-76 151 4" stroke="white" strokeWidth="5" fill="none"/>
      <circle cx="365" cy="200" r="23" fill="#d9e5ec" stroke="#a0b9ca"/>
      <text x="365" y="204" textAnchor="middle" fill="#526778" fontSize="13">成都</text>
    </svg>
    {model.markers.map(({kitchenId,label,href,point})=>{
      const kitchen=byId.get(kitchenId)!;
      return <Link className="pin" key={kitchenId} aria-label={label+' '+kitchen.title}
        style={{'--x':point.x+'%','--y':point.y+'%'} as CSSProperties} href={href}>
        <span>{label}</span>{price(kitchen)}
      </Link>;
    })}<span className="map-note">示意地图 · 不用于导航</span>
  </section>;
}
export function Results({items,state,scope,total=items.length,noFavorites=false}:{
  items:Kitchen[];state:Filters;scope:Scope;noFavorites?:boolean;total?:number
}) {
  const clear = listPath(scope);
  const page=state.page||1;
  return <>
    <h1 id="page-title">{scope==='saved'?'收藏的厨房':'找厨房'}</h1>
    <div className="search-controls"><form action={scopes[scope]} role="search" key={state.province+'|'+state.q+'|'+state.view}>
      {state.view==='map' && <input name="view" type="hidden" value="map"/>}
      <label className="field-region">地区<select className="province-select" name="province" defaultValue={state.province}>
        <option value="">全部省份</option>{Object.entries(provinces).map(([code,label])=><option key={code} value={code}>{label}</option>)}
      </select></label>
      <label className="field-query">关键词<input name="q" type="search" maxLength={80} defaultValue={state.q} placeholder="搜菜名、地名或做客内容"/></label>
      <button className="button button-primary">搜索</button>
    </form>{((items.some(k=>k.demo) && canShowDemoMap(state.province)) || (state.province && items.some(k=>k.geo)))&&<nav className="view-choice" aria-label="显示方式">
      {(['cards','map'] as const).map(view=><Link key={view} href={listPath(scope,{...state,view})}
        aria-current={view===state.view?'true':undefined}>{view==='cards'?'列表':'地图'}</Link>)}
    </nav>}</div>
    <div className="result-bar"><strong>{total} 家厨房</strong>
      {(state.province||state.area||state.q) && <Link className="text-link" href={clear}>清除筛选</Link>}
    </div>
    {!items.length ? <div className="empty"><h2>{noFavorites?'还没有收藏的厨房':'没有找到匹配的厨房'}</h2>
      <p>{noFavorites?'逛逛看，遇到喜欢的就点一下爱心。':'换个关键词，或者试试其他地区。'}</p>
      <Link className="text-link" href={noFavorites?'/kitchens':clear}>{noFavorites?'去找厨房':'清除筛选'}</Link>
    </div> : state.view==='map' ? <div className="map-layout">
      <Cards items={items} scope={scope} state={state}/>{items.some(k=>k.demo) ? <DemoMap items={items} scope={scope} state={state}/> : <GeographicPanel items={items} scope={scope} state={state}/>}
    </div> : <Cards items={items} scope={scope} state={state}/>}
    {(page>1||page*pageSize<total)&&<nav className="result-bar" aria-label="厨房分页">
      {page>1&&<Link className="button button-small" href={listPath(scope,{...state,page:page-1})}>上一页</Link>}
      <span>第 {page} 页</span>
      {page*pageSize<total&&<Link className="button button-small" href={listPath(scope,{...state,page:page+1})}>下一页</Link>}
    </nav>}
  </>;
}
