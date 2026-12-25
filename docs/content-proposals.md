# Texts still to be decided

Every placeholder on the site, where it is, and a proposed Bulgarian text. **Nothing here is on the site yet.**
Pick, change or reject each one; then the text goes into the file named. A `LAUNCH=1` build prints a warning while
any `[placeholder]` is left.

## Shop texts (`src/i18n/bg.ts`)

| # | Where customers see it | Now | Proposal |
|---|---|---|---|
| 1 | Under the title of "Японски ножове" (`shop.intro`) | [Едно изречение как избирате какво да предлагате.] | Предлагаме само ножове, които сами бихме заточвали с удоволствие: добра стомана, точна геометрия и удобна дръжка. |
| 2 | Product page, "Грижа и заточване" (`product.careText`) | [Кратка бележка за грижа според стоманата и че предлагате заточване в София.] | Мийте ножа на ръка и го подсушавайте веднага, особено ако стоманата е въглеродна: тя потъмнява и може да ръждяса. Режете върху дърво или мека пластмаса, никога кости и замразени храни. Когато се затъпи, можем да го заточим в ателиетата ни в София и Варна или по куриер. |
| 3 | Home page, the postmark on the workshop photo (`home.workshopPostmarkYear`) | empty; the postmark shows three dots | The year the photo was taken, if you know it, e.g. 1975. Otherwise leave it: the dots look intentional. |

Text 1 is a claim about how you choose. Use it only if it is true. Text 2 applies to every product, so it covers both
carbon and stainless steel.

## Company details (`src/config/site.ts`, shown on all four legal pages)

There is nothing to propose here, only facts to fill in: company name, ЕИК, VAT number (or remove the line), registered
address, address for returned goods.

If the company is **not** registered for VAT, "ДДС включено" on the product pages (`product.vatIncluded`) and "с включен
ДДС" on the legal pages are wrong and must go.

## Legal pages (`src/i18n/legal.ts`)

| # | Page | Now | Proposal |
|---|---|---|---|
| 4 | Доставка и плащане | Изпращаме до [брой] работни дни | 2 |
| 5 | Доставка и плащане | Доставката обикновено отнема [брой] работни дни | 1–2 |
| 6 | Доставка и плащане | [Да се посочи дали пратките се изпращат с опция „Преглед преди плащане“.] | Можете да прегледате пратката, преди да я платите. *(Only if you order that option from the courier.)* |
| 7 | Доставка и плащане | [Да се опише какъв документ за покупката получава клиентът.] | Wait for the accountant's answer on receipts for cash on delivery. |
| 8 | Право на отказ и връщане | [Да се провери от юрист: … цената на стандартната доставка …] | A lawyer's decision. The careful version for customers: „Връщаме и цената на най-евтината стандартна доставка, която сте платили при получаването.“ |
| 9 | Политика за поверителност | [име на счетоводната фирма] | The accountant's name, or remove the line. |
| 10 | Политика за поверителност | [Да се опишат точните гаранции …] | Cloudflare и Resend участват в Рамката за защита на данните ЕС–САЩ и прилагат стандартни договорни клаузи. *(The lawyer checks this against both companies' current agreements.)* |
| 11 | Политика за поверителност | [Да се посочат точните срокове …] | The accountant names the periods for accounting documents; for the rest, e.g. „до 2 години след доставката, колкото трае законовата гаранция“. |
| 12 | Общи условия, Политика за поверителност | в сила от [дата] | The launch date. |

## Not placeholders, but worth a look

- `product.payNote` says "Плащане в брой/ с карта при получаване." Is paying the courier by card always possible? If
  not: "Плащане при получаване (наложен платеж)." There is also a stray space after "брой/".
- `product.shipsFrom` says "Изпращане от София". Right for every product?
- `home.trust` says "Изпращаме с куриер по ваш избор"; the cart and the legal pages say Econt or Speedy.
- `home.trust` offers "наложен платеж / банков превод", but bank transfer is switched off.
- `home.sharpeningText`: "гр София, и гр. Варна" → "в София и Варна". `home.workshopText`: "1939г." → "1939 г.".
- The checkout doesn't mention the terms. After the legal review, consider a line above the button: „С изпращането на
  поръчката приемате Общите условия.“ with a link.
