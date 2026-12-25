import { expect, it } from 'vitest';
import { splitDeliveryNote } from '../src/lib/catalog';

it('takes the delivery time out of the summary', () => {
  expect(splitDeliveryNote('Готварски нож с острие 24 см. Доставка до 30 работни дни.')).toEqual({ text: 'Готварски нож с острие 24 см.', note: 'Доставка до 30 работни дни' });
  expect(splitDeliveryNote('Доставка до 10 работни дни. Нож за хляб.')).toEqual({ text: 'Нож за хляб.', note: 'Доставка до 10 работни дни' });
  expect(splitDeliveryNote('Доставка до 30 работни дни')).toEqual({ text: '', note: 'Доставка до 30 работни дни' });
});

it('leaves other summaries alone', () => {
  for (const s of ['', 'Готварски нож с острие 20 см.', 'Бърза доставка до офис.']) expect(splitDeliveryNote(s)).toEqual({ text: s, note: '' });
});
