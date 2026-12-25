import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { specRows, splitSpecs } from '../src/lib/catalog';

const story = 'Yaxell е японски производител от град Секи, с история от 1932 г. Секи е сред най-старите центрове на японското ножарство: преди векове там са се ковали мечове.';
const series = 'Ran 69 е серия с дамаска стомана от 69 слоя и черна дръжка от микарта.';
const description = `${series}\n\nОстрие: 69 слоя, сърцевина от VG10.\nТвърдост: 61 HRC.\nДръжка: микарта (ленено платно и смола), черна.\nВ комплекта: дървен калъф.\nПроизход: Япония.\n\n${story}`;

it('takes the specification lines out of a description and leaves its sentences', () => {
  expect(splitSpecs(description)).toEqual({
    text: `${series}\n\n${story}`,
    rows: [['Острие', '69 слоя, сърцевина от VG10'], ['Твърдост', '61 HRC'], ['Дръжка', 'Микарта (ленено платно и смола), черна'], ['В комплекта', 'Дървен калъф'], ['Произход', 'Япония']],
  });
  expect(splitSpecs('Острие: гъвкаво.\nОстрие: с алвеоли.').rows).toEqual([['Острие', 'Гъвкаво, с алвеоли']]);
  expect(splitSpecs('Внимание: не е сатър.')).toEqual({ text: 'Внимание: не е сатър.', rows: [] });
  expect(splitSpecs('')).toEqual({ text: '', rows: [] });
});

const fields = (steel: string) =>
  ({ type: ['Вид', 'Сантоку'], edge: ['Острие', steel], rest: [['Дължина на острието', '165 мм'], ['Дръжка', 'Микарта, черна'], ['Тегло', '']] }) as Parameters<typeof specRows>[0];

it('merges them with the product fields, each fact once and all about the blade in one row', () => {
  expect(specRows(fields('VG10, 61 HRC'), splitSpecs(description).rows)).toEqual([
    ['Вид', 'Сантоку'], ['Острие', '69 слоя, сърцевина от VG10, 61 HRC'], ['Дължина на острието', '165 мм'],
    ['Дръжка', 'Микарта (ленено платно и смола), черна'], ['В комплекта', 'Дървен калъф'], ['Произход', 'Япония'],
  ]);
});

it('names the steel in the blade row when the description does not', () => {
  const edge = (steel: string, text = '') => new Map(specRows(fields(steel), splitSpecs(text).rows)).get('Острие');
  expect(edge('CROMOVA 18, 56–58 HRC', 'Стомана: CROMOVA 18.\nТвърдост: 56–58 HRC.\nОстрие: с алвеоли.')).toBe('Стомана CROMOVA 18, с алвеоли, 56–58 HRC');
  expect(edge('VG10, 61 HRC')).toBe('Стомана VG10, 61 HRC');
  expect(edge('Неръждаема, с DLC покритие', 'Стомана: неръждаема, с DLC покритие.')).toBe('Неръждаема стомана, с DLC покритие');
  expect(edge('Молибден-ванадиева', 'Острие: гъвкаво, от молибден-ванадиева неръждаема стомана.')).toBe('Гъвкаво, от молибден-ванадиева неръждаема стомана');
  expect(edge('')).toBeUndefined();
});

it('keeps the cards of a half-empty last row the size of the others', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  expect(css).toMatch(/\n\.grid \{ display: grid; grid-template-columns: repeat\(auto-fill/);
  expect(css).not.toMatch(/\.card \{[^}]*flex: 1/);
});
