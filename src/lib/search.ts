// Search on /tarsene/. It compares words in Latin letters without case, accents or doubled letters, so "сантоку" finds
// "Santoku", "глобал" finds "Global" and "яксел" finds "Yaxell". No Astro imports, so tests can run it.
import { transliterate } from './catalog';

export const QUERY_MAX = 80;
export type SearchRow = { id: string; name: string; brand: string; type: string; series: string; category: string; skus: string | null };

const plain = (text: string) =>
  transliterate(text.normalize('NFKD').replace(/и\u0306/gi, 'й').replace(/[\u0300-\u036f]/g, ''))
    .replace(/(\d)[.,](\d)/g, '$1p$2') // 16,5 and 16.5 are one word
    .replace(/[-–]/g, '') // G-2 and G2, YL-36000 and YL36000
    .replace(/x/g, 'ks')
    .replace(/([a-z])\1/g, '$1');
const words = (text: string) => plain(text).split(/[^a-z0-9]+/).filter(Boolean);

/** A long word also matches in another form: "комплекти" finds "комплект". */
const stem = (word: string) => (word.length >= 6 && !/\d/.test(word) ? word.replace(/[aeiouy]+$/, '') : word);
// Short words count only at the start: "ran" is a series, not a part of "филетиране".
const matches = (word: string, token: string) => (token.length < 4 ? word.startsWith(token) : word.includes(token));

/** Ids of the products that have every word of the query, those with the words in their name first; else in the rows' order. */
export function searchIds(rows: SearchRow[], query: string): string[] {
  const tokens = words(query.slice(0, QUERY_MAX)).map(stem);
  if (!tokens.length) return [];
  const found: { id: string; score: number }[] = [];
  for (const r of rows) {
    const name = words(`${r.name} ${r.skus ?? ''}`);
    const knife = r.category === 'gotvarski' || r.category === 'malki' ? 'нож ножове ножа' : '';
    const other = words(`${r.brand} ${r.type} ${r.series} ${knife}`);
    let score = 0;
    const all = tokens.every((t) => {
      if (name.includes(t)) score += 3;
      else if (name.some((w) => matches(w, t))) score += 2;
      else if (!other.some((w) => matches(w, t))) return false;
      return true;
    });
    if (all) found.push({ id: r.id, score });
  }
  return found.sort((a, b) => b.score - a.score).map((f) => f.id);
}
