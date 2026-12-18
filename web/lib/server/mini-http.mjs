import {checkRateLimit,ratePolicy} from './rate-limit.mjs';
import {HttpError} from './http.mjs';

const codes={
 400:'invalid_request',401:'unauthorized',403:'forbidden',404:'not_found',409:'conflict',
 413:'too_large',415:'unsupported_media_type',429:'rate_limited',502:'upstream_unavailable',503:'unavailable'
};
const noStore={'Cache-Control':'no-store'};

// Mini program calls authenticate with a dedicated Bearer token, never a Web cookie.
// Requests without an Origin header are expected, so the Web same-origin check does not apply.
export async function miniApi(request,handler){
 try{
  const limit=await checkRateLimit(request,{policy:ratePolicy(request)}).catch(error=>{
   console.error('Xiangjian mini limit unavailable',error?.code||error?.name||'unknown');
   throw new HttpError(503,'请求暂时无法处理，请稍后重试。',{'Retry-After':'10'});
  });
  if(!limit.allowed)throw new HttpError(429,'请求太频繁，请稍后再试。',{'Retry-After':String(limit.retryAfter)});
  const data=await handler();
  if(data instanceof Response)return data;
  return Response.json(data,{headers:noStore});
 }catch(error){
  if(error instanceof HttpError){
   const headers=new Headers(error.headers);
   for(const [key,value] of Object.entries(noStore))headers.set(key,value);
   return Response.json({error:error.message,code:codes[error.status]||'error'},{status:error.status,headers});
  }
  console.error('Xiangjian mini API operation failed',error?.code||error?.name||'unknown');
  return Response.json({error:'服务暂时不可用，请稍后重试。',code:'server_error'},{status:500,headers:noStore});
 }
}