import sharp from 'sharp';
import { provinceCode } from '../provinces.ts';
import { isExperienceMode, photoKinds } from '../experience.ts';
const fail = message => { throw Object.assign(new Error(message),{ownerValidation:true}); };
export function validKitchen(input,partial=false){
  if(!input || typeof input !== 'object' || Array.isArray(input)) fail('厨房资料格式不正确。');
  const output={};
  for(const [key,max] of [['title',48],['area',48],['intro',500]]){
    if(partial && !Object.hasOwn(input,key)) continue;
    const text = typeof input[key] === 'string' ? input[key].trim() : '';
    if(!text || text.length>max) fail('请检查厨房名称、地区和介绍。');
    output[key]=text;
  }
  if(!partial || Object.hasOwn(input,'province')){
    const province=provinceCode(input.province);
    if(!province)fail('请选择有效省份。');
    output.province=province;
  }
  for(const [key,max] of [['priceFen',9999900],['capacity',50]]){
    if(partial && !Object.hasOwn(input,key))continue;
    if(!Number.isSafeInteger(input[key]) || input[key]<1 || input[key]>max)fail('费用或人数超过可用范围。');
    output[key]=input[key];
  }
  return output;
}
export const missingMedia=(kinds)=>photoKinds.filter(({id})=>!kinds.includes(id)).map(({id})=>id);
export const validKind = kind => kind === 'extra' || photoKinds.some(p=>p.id===kind);
export function validModes(value) {
  if(!Array.isArray(value) || value.length<1 || value.length>3 || !value.every(isExperienceMode)) fail('选择一个或多个有效体验方式。');
  return [...new Set(value)];
}
export function validPoint(input){
  if(input.lng==null && input.lat==null)return [null,null,null];
  if(typeof input.lng!=='number'||typeof input.lat!=='number'||!Number.isFinite(input.lng)||!Number.isFinite(input.lat)||
      input.lng<73||input.lng>135||input.lat<18||input.lat>54||!['gcj02','wgs84'].includes(input.crs))
    fail('请输入中国大陆范围内的有效经纬度并选择坐标系。');
  return [Math.round(input.lng*100)/100,Math.round(input.lat*100)/100,input.crs];
}
export function validEmail(value){
  const email=typeof value==='string'?value.trim().toLowerCase():'';
  if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('请输入被邀请人的登录邮箱。');
  return email;
}
export async function prepareImage(file){
  if(!(file instanceof Blob) || file.size < 1 || file.size>8*1024*1024 || !['image/jpeg','image/png','image/webp'].includes(file.type))fail('照片需为不超过 8 MB 的 JPG、PNG 或 WebP。');
  try{
    const image=sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:20e6,failOn:'warning'});
    const check=await image.metadata();
    if(!['jpeg','png','webp'].includes(check.format) || check.pages>1)fail('不支持这类图片。');
    const output=await image.rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer();
    if(output.byteLength>3*1024*1024)fail('照片压缩后仍过大。');
    return output;
  }catch{fail('无法读取照片。请选用正常的 JPG、PNG 或 WebP 静态照片。');}
}
