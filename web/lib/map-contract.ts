import type { ProvinceCode } from './provinces.ts';
export const demoMapProvince = 'CN-SC' satisfies ProvinceCode;
export function canShowDemoMap(province:ProvinceCode|''): boolean {
  return province===demoMapProvince;
}
export type DemoPoint = {unit:'percent'; x:number; y:number};
export type GeoPoint = {crs:'gcj02'|'wgs84'; lng:number; lat:number};
export type KitchenMapMarker<P> = Readonly<{kitchenId:string; label:string; href:string; point:P}>;
export type DemoMapModel = {kind:'demo'; markers:KitchenMapMarker<DemoPoint>[]};
export type GeographicMapModel = {kind:'geographic'; province:ProvinceCode; markers:KitchenMapMarker<GeoPoint>[]};
export function demoPoint(x:number,y:number):DemoPoint|null {
  return [x,y].every(n=>Number.isFinite(n) && n>=0 && n<=100) ? {unit:'percent',x,y} : null;
}
// Adapter for a real client SDK. No demo coordinates, no credential storage or geocoding here.
export interface MapAdapter {
  mount(container:HTMLElement, options:{
    model:GeographicMapModel; onSelect:(kitchenId:string)=>void;
  }):Promise<{update(model:GeographicMapModel):void; destroy():void}>;
}
