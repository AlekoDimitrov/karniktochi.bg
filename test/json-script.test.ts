import { expect, it } from 'vitest';
import { jsonForScript } from '../src/lib/json-script';

it('can’t be ended by "</script>" in the data, and parses back to the same value', () => {
  const value = [{ title: 'Гюто </script><script>alert(1)</script> <!--' }];
  expect(jsonForScript(value)).not.toContain('<');
  expect(JSON.parse(jsonForScript(value))).toEqual(value);
});
