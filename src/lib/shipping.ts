// Free shipping: the shop pays the courier for orders ABOVE an amount in euro, which the owner sets in /admin/texts/
// (text `shipping.freeOver`, a whole number; empty = no free shipping). Used by the server and in the browser.

export const isFreeShipping = (totalCents: number, freeOver: string) =>
  /^\d+$/.test(freeOver) && totalCents > Number(freeOver) * 100;
