// Which care notes a knife's page shows, from its handle and steel as written in the admin. The words are in
// bg.product.care. No Astro imports, so tests can run it.
export type CareNote = 'all' | 'dishwasher' | 'wood' | 'carbon';

// Pakkawood and reinforced laminate are wood too (veneers pressed with resin); micarta and steel are not.
const WOOD = /дърв|пакауд|ламинат|хоноки|магнолия|бук(?!\p{L})|дъб(?!\p{L})|орех|ясен(?!\p{L})|абанос|палисандър|кестен|махагон|бряст|венге|wood|walnut|oak/iu;
// Antler is not wood, but must stay out of the dishwasher too, so the note about placing it there is left out.
const ANTLER = /еленов рог/iu;
// Steels that rust by their nature, whatever they are clad with.
const CARBON_STEEL = /(?:shiro|ao)gami|(?:широ|ао)гами|(?:white|blue) (?:steel|paper|#?\d)|(?:бяла|синя) (?:стомана|хартия)/iu;
// "Въглеродна" alone is carbon steel; "високовъглеродна неръждаема" is not.
const CARBON_WORD = /карбон|въглерод|carbon/iu;
const STAINLESS = /неръжд|stainless/iu;

export function careNotes(product: { category: string; steel: string; handle: string }): CareNote[] {
  if (product.category !== 'gotvarski' && product.category !== 'malki') return [];
  const { steel, handle } = product;
  const carbon = CARBON_STEEL.test(steel) || (CARBON_WORD.test(steel) && !STAINLESS.test(steel));
  const wood = WOOD.test(handle);
  // Wood and carbon steel never go in the dishwasher; for the rest it depends on how the knife is placed in it.
  if (!wood && !carbon) return ANTLER.test(handle) ? ['all'] : ['all', 'dishwasher'];
  return ['all', ...(wood ? (['wood'] as const) : []), ...(carbon ? (['carbon'] as const) : [])];
}
