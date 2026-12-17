import Link from 'next/link';
import type { CSSProperties } from 'react';
import { detailHref,price,type Kitchen,type Filters,type Scope } from '../lib/visitor';
const project=(n:number,min:number,max:number)=>max-min<1e-6?50:15+70*(n-min)/(max-min);
export function GeographicPanel({items,scope,state}:{items:Kitchen[];scope:Scope;state:Filters}) {
  const pinned=items.filter(k=>k.geo);
  if(!pinned.length)return null;
  // Plotted data is accurate in its native coordinate system. Do not merge WGS84 and GCJ-02.
  const system=pinned.some(k=>k.geo!.crs==='gcj02')?'gcj02':'wgs84';
  const usable=pinned.filter(k=>k.geo!.crs===system);
  const lng=usable.map(k=>k.geo!.lng),lat=usable.map(k=>k.geo!.lat);
  return <section className="map-area shared-locations" aria-label="厨房公开位置">
    {usable.map(k=><Link key={k.id} className="pin" aria-label={k.area+' '+k.title}
       style={{'--x':project(k.geo!.lng,Math.min(...lng),Math.max(...lng))+'%',
        '--y':(100-project(k.geo!.lat,Math.min(...lat),Math.max(...lat)))+'%'} as CSSProperties}
       href={detailHref(k.slug||k.id,scope,state)}><span>{k.area}</span>{price(k)}</Link>)}
    <span className="map-note">公开位置示意，不用于导航。无同坐标系位置的厨房仍在列表中。</span>
  </section>;
}
