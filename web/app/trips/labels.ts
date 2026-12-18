export const statuses:{[key:string]:string}={
  pending:'待主人确认', confirmed:'已确认', completed:'已完成', cancelled:'已取消', rejected:'未接受', expired:'已过期'
};
export function slotClock(minute:number):string{
  return String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
}
export async function readJson(response:Response){
  const result=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(typeof result.error==='string'?result.error:
    typeof result.message==='string'?result.message:'暂时不能完成操作，请稍后重试。');
  return result;
}
