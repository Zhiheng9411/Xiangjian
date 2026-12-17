import data from './generated/kitchens.json';
import type { Kitchen } from './visitor';
// Replace this demonstration adapter with the approved-public-kitchen query.
// All visitor reads go through this boundary; the old owner workspace stays isolated.
const examples: Kitchen[] = data;
export const getKitchens = async (): Promise<Kitchen[]> => examples;
export const getKitchen = async (id: string): Promise<Kitchen | undefined> =>
  (await getKitchens()).find(k => k.id === id);
