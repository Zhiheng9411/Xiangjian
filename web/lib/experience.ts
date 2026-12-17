export const photoKinds = [
  {id:'kitchen',label:'厨房',hint:'灶台、案板或平时做饭的地方'},
  {id:'surroundings',label:'环境',hint:'院子、餐桌或家周围的样子'},
  {id:'ingredients',label:'食材',hint:'常用食材或当天准备的原料'},
  {id:'cooking',label:'烹饪过程',hint:'备菜、用灶或动手做饭的过程'},
  {id:'dish',label:'菜品',hint:'平时端上桌的一道家常菜'},
] as const;
export type PhotoKind = (typeof photoKinds)[number]['id'];
export const experienceModes = {
  meal: '预订菜品或搭伙',
  cooking: '共同做饭',
  discuss: '与主人协商'
} as const;
export type ExperienceMode = keyof typeof experienceModes;
export const isExperienceMode=(v:unknown): v is ExperienceMode =>
  typeof v==='string' && Object.hasOwn(experienceModes,v);
export function supportsMode(modes:readonly ExperienceMode[], candidate:unknown): candidate is ExperienceMode {
  return isExperienceMode(candidate) && modes.includes(candidate);
}
// Assets must be validated uploads, not preview images or placeholders.
export function missingPhotoKinds(assets:Partial<Record<PhotoKind,unknown>>) {
  return photoKinds.filter(({id})=> !Object.hasOwn(assets,id) || !assets[id]);
}
