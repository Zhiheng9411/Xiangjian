import {HttpError} from './http.mjs';

const endpoint='https://restapi.amap.com/v5/place/text';
const cap=128*1024;
const categories='110000|150000'; // Public scenic sites/parks and transport landmarks, not residences.
const noControls=/[\p{Cc}\p{Cf}]/gu;
const privateAddress=/(?:\p{N}+\s*(?:号楼|号|幢|栋|室|单元)|家庭住址|私人住宅|身份证|手机号)/u;
const normalize=(input)=>typeof input==='string'?input.normalize('NFKC').replace(noControls,'').trim():'';
const clean=(input,max)=>normalize(input).replace(/[<>\x60]/g,'').replace(/\s+/g,' ').slice(0,max);

export function amapConfigured(env=process.env){
  return env.XJ_AMAP_POI==='1' && !!env.AMAP_WEB_SERVICE_KEY?.trim();
}
export function normalizeAmapInput(body){
  const query=normalize(body?.query);
  const region=normalize(body?.region);
  if(query.length<2||query.length>48||!/[\p{L}]/u.test(query)||privateAddress.test(query)||
      !/^[\p{L}\p{N}\s《》·（）()\-]+$/u.test(query))
    throw new HttpError(400,'请填写 2–48 字的公共地标关键词，不要输入家庭地址、房号或联系方式。');
  if(!/^(?:\d{3,6}|[\p{Script=Han}]{2,20}(?:市|自治州|地区|盟))$/u.test(region))
    throw new HttpError(400,'请填写完整中文城市名，如成都市，或填写高德行政区编码。');
  return {query,region};
}
async function readBounded(response){
  if(!response.ok||!response.headers.get('content-type')?.toLowerCase().includes('application/json'))
    throw Error('Unexpected upstream response');
  if(Number(response.headers.get('content-length'))>cap)throw Error('Response too large');
  const reader=response.body?.getReader();
  if(!reader)throw Error('No response body');
  const decoder=new TextDecoder();
  let size=0,text='';
  try {
    while(true){
      const chunk=await reader.read();
      if(chunk.done)break;
      size+=chunk.value.byteLength;
      if(size>cap){await reader.cancel().catch(()=>{});throw Error('Response too large');}
      text+=decoder.decode(chunk.value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  } finally {reader.releaseLock();}
}
function normalizeAmapResponse(data){
  if(data?.status!=='1'||!Array.isArray(data?.pois))throw Error('POI provider returned an error');
  const out=[],seen=new Set();
  for(const poi of data.pois.slice(0,30)){
    if(typeof poi?.typecode!=='string'||!/^(11|15)\d{4}$/.test(poi.typecode)||
        typeof poi.location!=='string'||!/^\d{2,3}(?:\.\d{1,8})?,\d{2}(?:\.\d{1,8})?$/.test(poi.location))continue;
    const [lng,lat]=poi.location.split(',').map(Number);
    const name=clean(poi.name,80);
    if(!name||privateAddress.test(name)||lng<73||lng>135||lat<18||lat>54)continue;
    const region=[clean(poi.cityname,40),clean(poi.adname,40)].filter(Boolean).join(' · ');
    const point={name,region,lng:Math.round(lng*100)/100,lat:Math.round(lat*100)/100,crs:'gcj02'};
    const key=[point.name,point.lng,point.lat].join('|');
    if(seen.has(key))continue;
    seen.add(key);out.push(point);
    if(out.length===6)break;
  }
  return out;
}
export async function findAmapPoi(body,{env=process.env,fetcher=fetch}={}){
  if(!amapConfigured(env))throw new HttpError(503,'高德地点搜索未启用，仍可手动填写大致坐标。');
  const {query,region}=normalizeAmapInput(body);
  const url=new URL(endpoint);
  url.search=new URLSearchParams({
    key:env.AMAP_WEB_SERVICE_KEY.trim(),keywords:query,region,city_limit:'true',
    types:categories,page_size:'8',page_num:'1',output:'json',
  }).toString();
  try {
    const response=await fetcher(url,{method:'GET',redirect:'error',cache:'no-store',
      headers:{Accept:'application/json'},signal:AbortSignal.timeout(4200)});
    return normalizeAmapResponse(await readBounded(response));
  }catch{
    // Never log the URL, provider body, user keywords, or provider credential.
    throw new HttpError(502,'高德暂未返回地点，请稍后重试或手动填写大致坐标。');
  }
}
