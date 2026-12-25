// The quiz that suggests a knife. Fixed rules, no AI: every suggestion is a product that is in stock now, and an
// answer always gives the same kind of knife. The words are in bg.quiz. No Astro imports, so tests can run it.
import { splitDeliveryNote } from './catalog';

/** What each first answer means: the products' types ("Вид" in the admin) and the menu group with all of them. */
export const JOBS = {
  vsichko: { types: ['Готварски нож', 'Сантоку', 'Кирицуке'], group: 'za-vsichko' },
  zelenchutsi: { types: ['Накири', 'Усуба', 'Сантоку'], group: 'za-zelenchutsi' },
  meso: { types: ['Нож за месо', 'Нож за транжиране', 'Нож за обезкостяване'], group: 'za-meso' },
  riba: { types: ['Деба', 'Янаги', 'Нож за филетиране'], group: 'za-riba' },
  hlyab: { types: ['Нож за хляб'], group: 'za-hlyab' },
  drebno: { types: ['Paring', 'Petty / Utility'], group: 'za-zelenchutsi' },
} as const;
export type Job = keyof typeof JOBS;

/** The questions, by the names used in the address, with their answers. 'tochene' leads to the sharpening page. */
export const QUESTIONS = {
  za: ['vsichko', 'zelenchutsi', 'meso', 'riba', 'hlyab', 'drebno', 'tochene'],
  razmer: ['malak', 'sreden', 'golyam', 'vseedno'],
  byudzhet: ['do100', 'do200', 'nad200', 'vseedno'],
  srok: ['sega', 'chakam', 'vseedno'],
} as const;
type Name = keyof typeof QUESTIONS;
export type Given = { [K in Name]?: (typeof QUESTIONS)[K][number] };
export type Answers = Required<Omit<Given, 'za'>> & { za: Job };

/** The valid answers in an address; anything else counts as not answered. */
export const readAnswers = (params: URLSearchParams): Given =>
  Object.fromEntries(
    Object.entries(QUESTIONS).flatMap(([name, options]) => {
      const value = params.get(name);
      return value && (options as readonly string[]).includes(value) ? [[name, value]] : [];
    }),
  );
export const isComplete = (a: Given): a is Answers => !!a.za && a.za !== 'tochene' && !!a.razmer && !!a.byudzhet && !!a.srok;

export type QuizRow = { id: string; length: number | null; summary: string; price: number; stock: number };

/** Up to three knives in stock, cheapest first: the cheapest, the middle and the dearest of those that fit. */
export function pickKnives(rows: QuizRow[], a: Answers): { ids: string[]; exact: boolean } {
  const inStock = rows.filter((r) => r.stock > 0).sort((x, y) => x.price - y.price || (x.id < y.id ? -1 : 1));
  // "Short" and "long" are for the job: a long petty is shorter than a short bread knife.
  const lengths = [...new Set(inStock.flatMap((r) => r.length ?? []))].sort((x, y) => x - y);
  const third = (n: number) => lengths[Math.floor(((lengths.length - 1) * n) / 3)] ?? 0;
  const size = (r: QuizRow) => {
    if (a.razmer === 'vseedno') return true;
    if (r.length === null) return false;
    if (a.razmer === 'malak') return r.length <= third(1);
    return a.razmer === 'golyam' ? r.length > third(2) : r.length > third(1) && r.length <= third(2);
  };
  const budget = (r: QuizRow) =>
    a.byudzhet === 'vseedno' || (a.byudzhet === 'do100' ? r.price <= 10000 : a.byudzhet === 'do200' ? r.price > 10000 && r.price <= 20000 : r.price > 20000);
  const soon = (r: QuizRow) => a.srok !== 'sega' || !splitDeliveryNote(r.summary).note;

  // Nothing fits everything: give up the size first, then the time, and the budget last.
  const tries = [[size, soon, budget], [soon, budget], [budget], []];
  for (const [i, rules] of tries.entries()) {
    const fit = inStock.filter((r) => rules.every((rule) => rule(r)));
    if (!fit.length) continue;
    const at = [0, Math.floor((fit.length - 1) / 2), fit.length - 1];
    return { ids: [...new Set(at)].map((n) => fit[n].id), exact: i === 0 };
  }
  return { ids: [], exact: false };
}
