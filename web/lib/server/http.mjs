import {checkRateLimit} from './rate-limit.mjs';

export class HttpError extends Error {
  constructor(status,message,headers=undefined){super(message);this.status=status;this.headers=headers;}
}
export async function jsonBody(request) {
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))throw new HttpError(415,'请求格式不正确。');
  let text='';
  const reader=request.body?.getReader();
  if(!reader)throw new HttpError(400,'缺少请求内容。');
  const decoder=new TextDecoder();
  let size=0;
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>64*1024){await reader.cancel();throw new HttpError(413,'请求内容太长。');}
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
    const out=JSON.parse(text);
    if(!out||typeof out!=='object'||Array.isArray(out))throw Error('object required');
    return out;
  }catch(error){if(error instanceof HttpError)throw error;throw new HttpError(400,'请求内容无法读取。');}
  finally{reader.releaseLock();}
}
export async function api(request, handler) {
  try{
    if(!['GET','HEAD','OPTIONS'].includes(request.method)){
      const origin=request.headers.get('origin');
      const configured=process.env.SITE_URL && new URL(process.env.SITE_URL).origin;
      if(!origin||(origin!==new URL(request.url).origin && origin!==configured)||request.headers.get('sec-fetch-site')==='cross-site'){
        throw new HttpError(403,'请从本站页面发起请求。');
      }
    }
    const limit=await checkRateLimit(request).catch(error=>{
      console.error('Xiangjian write limit unavailable',error?.code||error?.name||'unknown');
      throw new HttpError(503,'请求暂时无法处理，请稍后重试。',{'Retry-After':'10'});
    });
    if(!limit.allowed)throw new HttpError(429,'请求太频繁，请稍后再试。',{'Retry-After':String(limit.retryAfter)});
    const data=await handler();
    if(data instanceof Response)return data;
    return Response.json(data, {headers:{'Cache-Control':'no-store'}});
  }catch(error){
    if(error instanceof HttpError){
      const headers=new Headers(error.headers);
      headers.set('Cache-Control','no-store');
      return Response.json({error:error.message},{status:error.status,headers});
    }
    // Database details can contain personal data; never log SQL parameters or send raw failures.
    console.error('Xiangjian API operation failed',error?.code||error?.name||'unknown');
    return Response.json({error:'服务暂时不可用，请稍后重试。'},{status:500,headers:{'Cache-Control':'no-store'}});
  }
}
