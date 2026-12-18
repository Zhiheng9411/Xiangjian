import type { ExperienceMode,PhotoKind } from './experience';
import {provinceCode,type ProvinceCode} from './provinces.ts';
import {canShowDemoMap} from './map-contract.ts';
import type {GeoPoint} from './map-contract';
export type Kitchen = {
  slug?:string; demo?:boolean; capacity?:number; geo?:GeoPoint; updatedAt?:string; province:ProvinceCode; id: string; title: string; area: string; activity: string;
  price: number; unit: string; photos: string[]; xy: number[]; count: number;
  modes: ExperienceMode[]; categoryPhotos?:Partial<Record<PhotoKind,string>>;
  score?: number; intro: string; steps: string[];
  reviews?: { id?:string; name: string; score: number; note: string; reply?:string }[];
};
export type Search = Record<string, string | string[] | undefined>;
export const pageSize=24;
export const scopes = { find: '/kitchens', saved: '/saved' } as const;
export type Scope = keyof typeof scopes;

export function readFilters(search: Search = {}) {
  const first = (key: string) => typeof search[key] === 'string' ? search[key] : '';
  const province=provinceCode(first('province'));
  return {
    ...(/^[1-9]\d{0,5}$/.test(first('page'))?{page:Number(first('page'))}:{}),
    province, q: first('q').trim().slice(0, 80), area: first('area').trim().slice(0, 30),
    view: first('view') === 'map' && !!province ? 'map' as const : 'cards' as const,
    from: first('from') === 'saved' ? 'saved' as const : 'find' as const,
  };
}
export type Filters = ReturnType<typeof readFilters>;
export function filterKitchens(items: Kitchen[], {q,area,province}: Filters) {
  const key = q.toLowerCase();
  return items.filter(k => (!province || k.province === province) && (!area || k.area === area) &&
    (!key || [k.title,k.area,k.activity,k.intro].join(' ').toLowerCase().includes(key)));
}
export function detailPath(id: string) { return '/kitchens/' + encodeURIComponent(id); }
export function listPath(scope: Scope, state: Partial<Filters> = {}) {
  return withFilters(scopes[scope], state, false);
}
export function detailHref(id: string, scope: Scope, state: Partial<Filters> = {}) {
  return withFilters(detailPath(id), {...state, from: scope}, true);
}
function withFilters(path: string, state: Partial<Filters>, detail: boolean) {
  const query = new URLSearchParams();
  if (state.province) query.set('province',state.province);
  if (state.area) query.set('area',state.area);
  if (state.q) query.set('q',state.q);
  if (state.view === 'map' && state.province) query.set('view','map');
  if (state.page && state.page>1) query.set('page',String(state.page));
  if (detail && state.from === 'saved') query.set('from','saved');
  return path + (query.size ? '?' + query : '');
}
export const photo = (id: string) => /^\/api\/media\/[a-z0-9-]+$/i.test(id) ? id : '/visitor-assets/' + id + '.jpg';
export const price = (item: Kitchen) => '¥' + new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format(item.price);
export function rating(item: Kitchen) {
  const count = Number.isInteger(item.count) && item.count > 0 ? item.count : 0;
  const score = count >= 3 && item.score && item.score >= 1 && item.score <= 5 ? item.score.toFixed(1) : null;
  return { score, label: count ? count + ' 条评价' : '暂无评价' };
}
