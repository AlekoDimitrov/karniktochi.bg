// Search on /tarsene/. It compares words in Latin letters without case, accents or doubled letters, so "сантоку" finds
// "Santoku", "глобал" finds "Global" "яксел" finds "Yaxell" and "тоджиро" finds "Tojiro". No Astro imports, so tests can run it.
import { transliterate } from './catalog';

export const QUERY_MAX = 80;
export type SearchRow = { id: string; name: string; brand: string; type: string; series: string; category: string; skus: string | null };

/** What customers also call these knives; the products' names no longer say it. */
const ALSO: Record<string, string> = { Paring: 'за белене почистване', 'Petty / Utility': 'универсален универсални пети ютилити', 'Нож за дране': 'skinning skinner knife месо' };
/** Other names of a brand. */
const BRAND_ALSO: Record<string, string> = { Tojiro: 'fujitora' };

const plain = (text: string) =>
  transliterate(text.normalize('NFKD').replace(/и\u0306/gi, 'й').replace(/[\u0300-\u036f]/g, ''))
    .replace(/(\d)[.,](\d)/g, '$1p$2') // 16,5 and 16.5 are one word
    .replace(/[-–]/g, '') // G-2 and G2, YL-36000 and YL36000
    .replace(/x/g, 'ks')
    .replace(/dzh/g, 'j') // тоджиро is Tojiro
    .replace(/([a-z])\1/g, '$1');
// Product names share most of their words, so each word is worked out once and kept (up to a limit) while the Worker lives.
const known = new Map<string, string[]>();
const KNOWN_MAX = 5000;
const word = (raw: string) => {
  let out = known.get(raw);
  if (!out) {
    out = plain(raw).split(/[^a-z0-9]+/).filter(Boolean);
    if (known.size >= KNOWN_MAX) known.clear();
    known.set(raw, out);
  }
  return out;
};
const words = (text: string) => text.split(/\s+/).flatMap(word);

/** A long word also matches in another form: "комплекти" finds "комплект". */
const stem = (w: string) => (w.length >= 6 && !/\d/.test(w) ? w.replace(/[aeiouy]+$/, '') : w);
// Short words count only at the start: "ran" is a series, not a part of "филетиране".
const matches = (w: string, token: string) => (token.length < 4 ? w.startsWith(token) : w.includes(token));

/** Ids of the products that have every word of the query, those with the words in their name first; else in the rows' order. */
export function searchIds(rows: SearchRow[], query: string): string[] {
  const tokens = words(query.slice(0, QUERY_MAX)).map(stem);
  if (!tokens.length) return [];
  const found: { id: string; score: number }[] = [];
  for (const r of rows) {
    const name = words(`${r.name} ${r.skus ?? ''}`);
    const knife = r.category === 'gotvarski' || r.category === 'malki' ? 'нож ножове ножа' : '';
    const other = words(`${r.brand} ${r.type} ${r.series} ${knife} ${ALSO[r.type] ?? ''} ${BRAND_ALSO[r.brand] ?? ''}`);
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
