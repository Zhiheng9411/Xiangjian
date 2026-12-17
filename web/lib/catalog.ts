import data from './generated/kitchens.json';
import type { Kitchen } from './visitor';
// Real admin-approved modes and photos belong to the experience in the shared database.
const config: Record<string, Pick<Kitchen,'modes'|'categoryPhotos'>> = {
  'chongzhou-chicken': {modes:['meal'],categoryPhotos:{dish:'340',cooking:'17'}},
  'dujiangyan-tofu': {modes:['meal','cooking'],categoryPhotos:{dish:'358',cooking:'355',ingredients:'354'}},
  'qionglai-garden': {modes:['cooking','discuss'],categoryPhotos:{surroundings:'123'}},
  'pengzhou-family': {modes:['meal'],categoryPhotos:{dish:'101'}},
  'dayi-pork': {modes:['meal'],categoryPhotos:{dish:'140'}},
  'pujiang-rice': {modes:['discuss'],categoryPhotos:{kitchen:'213'}},
};
const examples: Kitchen[] = data.map(row=>({...row,province:'CN-SC',...(config[row.id] ?? {modes:[]})}));
export const getKitchens = async (): Promise<Kitchen[]> => examples;
export const getKitchen = async (id: string): Promise<Kitchen | undefined> =>
  (await getKitchens()).find(k => k.id === id);
