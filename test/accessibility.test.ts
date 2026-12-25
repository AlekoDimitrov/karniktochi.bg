// Rules from the accessibility review of 2026-12-25 that can be checked in the source.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync('src/styles/global.css', 'utf8');
const read = (f: string) => readFileSync(f, 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}: *(#[0-9a-f]{6})`, 'i'))![1];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (c: number[]) => {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

it('gives form fields a border of at least 3:1 against the field', () => {
  const rule = css.match(/input, select, textarea \{[^}]*border: [\d.]+px solid rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/)!;
  const [r, g, b, a] = rule.slice(1).map(Number);
  expect(contrast([r, g, b].map((v) => v * a + 255 * (1 - a)), [255, 255, 255])).toBeGreaterThanOrEqual(3);
});

it('shows the keyboard focus and the current page against their backgrounds', () => {
  expect(read('src/components/Footer.astro')).toContain('class="site-footer on-dark"');
  expect(contrast(rgb(token('accent')), rgb(token('ink')))).toBeGreaterThanOrEqual(3);
  expect(css).toMatch(/\.nav a\[aria-current='page'\] \{ border-bottom: 2px solid var\(--ink\)/);
});

it('ties messages to their fields and never disables a button that has the focus', () => {
  const checkout = read('src/pages/porachka/index.astro');
  expect(checkout).not.toContain('aria-errormessage');
  expect(checkout).not.toContain('submit.disabled');
  const cart = read('src/pages/kolichka/index.astro');
  for (const part of ["setAttribute('aria-describedby', warn.id)", "setAttribute('aria-invalid', 'true')", 'role="status" data-cart-live']) expect(cart).toContain(part);
});

it('has no link that leads to its own section', () => {
  expect(read('src/pages/index.astro').split('id="sharpening"')[1]).not.toContain('href="#sharpening"');
});
