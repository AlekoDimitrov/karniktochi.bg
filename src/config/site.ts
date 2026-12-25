// Social media profiles: the footer icons link here.
export const social = {
  facebook: 'https://www.facebook.com/sofiatochilar/',
  instagram: 'https://www.instagram.com/karniktochi/',
} as const;

/** The shop's address in parts, for the Organization data (the footer shows the same address, bg.footer.address). */
export const address = { street: 'ул. Цар Самуил 123', city: 'София', postalCode: '1000' } as const;

/**
 * The company behind the shop, shown on the legal pages. PLACEHOLDERS: replace everything in [square brackets]
 * before launch (docs/LAUNCH.md).
 */
export const company = {
  name: '[ИМЕ НА ФИРМАТА]',
  eik: '[ЕИК]',
  vat: '[ДДС НОМЕР, ако има регистрация]',
  address: '[СЕДАЛИЩЕ И АДРЕС НА УПРАВЛЕНИЕ]',
  returnsAddress: '[АДРЕС ЗА ВРЪЩАНЕ НА СТОКИ]',
} as const;
