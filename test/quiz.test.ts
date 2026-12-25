import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addProduct, variantIds } from './catalog-fixtures';
import { freshDb, setStock } from './d1';
import { bg } from '../src/i18n/bg';
import { quizRows } from '../src/lib/catalog';
import { collectionBySlug, KNOWN_TYPES } from '../src/lib/collections';
import { isComplete, JOBS, pickKnives, QUESTIONS, readAnswers, type Answers, type QuizRow } from '../src/lib/quiz';

const row = (id: string, price: number, length: number | null = 200, over: Partial<QuizRow> = {}): QuizRow => ({ id, price: price * 100, length, summary: '', stock: 1, ...over });
const any: Answers = { za: 'vsichko', razmer: 'vseedno', byudzhet: 'vseedno', srok: 'vseedno' };

describe('the knife quiz', () => {
  it('has words for every answer, and types and a group the menu knows', () => {
    for (const [name, options] of Object.entries(QUESTIONS))
      for (const o of ['title', ...options]) expect((bg.quiz as unknown as Record<string, Record<string, string>>)[name][o], `${name}.${o}`).toBeTruthy();
    for (const [job, { types, group }] of Object.entries(JOBS)) {
      expect(bg.quiz.why).toHaveProperty(job);
      expect(collectionBySlug(group), group).toBeDefined();
      for (const type of types) expect(KNOWN_TYPES).toContain(type);
    }
  });

  it('reads only known answers from the address', () => {
    expect(readAnswers(new URLSearchParams('za=meso&razmer=<b>&byudzhet=do100&x=1'))).toEqual({ za: 'meso', byudzhet: 'do100' });
    expect(isComplete({ za: 'meso', byudzhet: 'do100' })).toBe(false);
    expect(isComplete({ ...any, za: 'tochene' })).toBe(false);
    expect(isComplete(any)).toBe(true);
  });

  it('suggests the cheapest, a middle and the dearest in stock', () => {
    const rows = [row('e', 500), row('a', 50), row('gone', 10, 200, { stock: 0 }), row('c', 150), row('b', 90), row('d', 300)];
    expect(pickKnives(rows, any)).toEqual({ ids: ['a', 'c', 'e'], exact: true });
    expect(pickKnives([row('a', 50)], any).ids).toEqual(['a']);
    expect(pickKnives([], any)).toEqual({ ids: [], exact: false });
  });

  it('keeps to the budget, the size and the time', () => {
    const rows = [row('small', 80, 160), row('mid', 100, 180), row('mid2', 200, 200), row('long', 201, 240), row('later', 90, 160, { summary: 'Нож. Доставка до 30 работни дни.' })];
    const ids = (over: Partial<Answers>) => pickKnives(rows, { ...any, ...over }).ids;
    expect(ids({ byudzhet: 'do100', srok: 'sega' })).toEqual(['small', 'mid']);
    expect(ids({ byudzhet: 'do200' })).toEqual(['mid2']);
    expect(ids({ byudzhet: 'nad200' })).toEqual(['long']);
    expect(ids({ razmer: 'golyam' })).toEqual(['long']);
    expect(ids({ razmer: 'malak' })).not.toContain('long');
    expect(ids({ srok: 'sega' })).not.toContain('later');
    for (const srok of ['chakam', 'vseedno'] as const) expect(ids({ srok, byudzhet: 'do100' })).toContain('later');
  });

  it('gives up the size before the budget, and says so', () => {
    const rows = [row('short', 80, 160), row('mid', 150, 200), row('long', 300, 270)];
    expect(pickKnives(rows, { ...any, razmer: 'golyam', byudzhet: 'do100' })).toEqual({ ids: ['short'], exact: false });
  });

  describe('in the database', () => {
    let db: D1Database;
    let dispose: () => Promise<void>;
    beforeEach(async () => void ({ db, dispose } = await freshDb()));
    afterEach(() => dispose());
    it('reads published knives of the types, with price and stock', async () => {
      const id = await addProduct(db, { name: 'Накири', type: 'Накири', bladeLengthMm: 165 });
      await addProduct(db, { name: 'Чернова', type: 'Накири', status: 'draft' });
      await addProduct(db, { name: 'Хляб', type: 'Нож за хляб' });
      await setStock(db, (await variantIds(db, id))[0], 3);
      expect(await quizRows(db, { includeDemo: false }, JOBS.zelenchutsi.types)).toEqual([{ id, length: 165, summary: '', price: 10000, stock: 3 }]);
    });
  });
});
