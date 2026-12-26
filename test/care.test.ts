import { expect, it } from 'vitest';
import { bg } from '../src/i18n/bg';
import { careNotes } from '../src/lib/care';

const notes = (steel: string, handle: string, category = 'gotvarski') => careNotes({ steel, handle, category });

it('warns about the dishwasher for wooden handles only', () => {
  for (const wood of ['Дърво хоноки', 'Пакауд, черна', 'Подсилен ламинат, черен', 'Черен бук', 'Орех', 'Махагон', 'Бряст и махагон', 'Венге']) expect(notes('VG10', wood), wood).toEqual(['all', 'wood']);
  for (const other of ['Микарта, черна', 'Неръждаема стомана', '']) expect(notes('VG10', other), other).toEqual(['all', 'dishwasher']);
  expect(notes('VG10', 'Еленов рог')).toEqual(['all']);
});

it('explains rust and patina for carbon steel only', () => {
  for (const carbon of ['Карбонова', 'Въглеродна стомана, 62 HRC', 'Aogami Super', 'Shirogami #2, облечена с неръждаема стомана', 'Синя стомана', 'White #2', 'Aogami №2, въглеродна', 'Бяла стомана №3 (Shirogami), въглеродна'])
    expect(notes(carbon, 'Микарта'), carbon).toEqual(['all', 'carbon']);
  for (const stainless of ['CROMOVA 18, 56–58 HRC', 'VG10, 61 HRC', 'SG2, 63 HRC', 'Movax, 58 HRC', 'Високовъглеродна неръждаема', 'Молибден-ванадиева', ''])
    expect(notes(stainless, 'Микарта'), stainless).toEqual(['all', 'dishwasher']);
  expect(notes('Карбонова', 'Магнолия')).toEqual(['all', 'wood', 'carbon']);
});

it('has words for each note, and none for stones', () => {
  for (const n of ['all', 'dishwasher', 'wood', 'carbon'] as const) expect(bg.product.care[n]).not.toMatch(/\[|^$/);
  expect(notes('', 'Дърво', 'kamani')).toEqual([]);
});
