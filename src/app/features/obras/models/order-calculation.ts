/** Mirrors BFF ITEM_TAX_V1: canonical decimals, cents rounded HALF_UP per line. */
function scale(value: string | number | null | undefined, digits: number): bigint {
  const normalized = String(value ?? '0').trim().replace(',', '.');
  if (!/^\d+(?:\.\d*)?$/.test(normalized)) return 0n;
  const [whole, fraction = ''] = normalized.split('.');
  if (fraction.length > digits) return 0n;
  return BigInt(whole) * 10n ** BigInt(digits) + BigInt(fraction.padEnd(digits, '0') || '0');
}
export const moneyCents = (value: string | number | null | undefined) => scale(value, 2);
export const asMoney = (value: bigint) => Number(value) / 100;
export function rateValid(value: string | null | undefined): boolean {
  const raw = (value ?? '').trim().replace(',', '.');
  return !raw || (/^\d{1,3}(?:\.\d{0,4})?$/.test(raw) && Number(raw) <= 100);
}
export const rateApi = (value: string | null | undefined) => (value ?? '').trim().replace(',', '.') || null;
export function lineAmounts(quantity: string, price: string | number | null, period: number | null, icms?: string | null, ipi?: string | null) {
  const base = (scale(quantity, 6) * scale(price, 6) * BigInt(period || 1) + 5000000000n) / 10000000000n;
  const tax = (rate?: string | null) => (base * scale(rate, 4) + 500000n) / 1000000n;
  const icmsValue = tax(icms), ipiValue = tax(ipi);
  return {base, icms: icmsValue, ipi: ipiValue, total: base + ipiValue};
}

/** Compare the same basket only; unpriced/invalid items do not count as free. */
export function quoteAmounts(
  items: readonly {id: number; quantity: string; period: number | null}[],
  quote: {offers: readonly {item_id: number; unit_price: string | null; icms_rate?: string | null; ipi_rate?: string | null; selected?: boolean; available_quantity?: string | null}[]; freight: string; discount: string; other?: string},
  selectedOnly = false,
) {
  const offers = new Map(quote.offers.map(o => [o.item_id, o]));
  let base = 0n, ipi = 0n, icms = 0n, priced = 0, undeclared = 0, requested = 0;
  for (const item of items) {
    const offer = offers.get(item.id);
    if (selectedOnly && !offer?.selected) continue;
    requested++;
    if (!offer || !offer.unit_price?.trim() || !/^\d+(?:[.,]\d{0,6})?$/.test(offer.unit_price.trim()) ||
        !rateValid(offer.icms_rate) || !rateValid(offer.ipi_rate) ||
        (offer.available_quantity != null && Number(offer.available_quantity) < Number(item.quantity))) continue;
    const line = lineAmounts(item.quantity, offer.unit_price, item.period, offer.icms_rate, offer.ipi_rate);
    base += line.base; ipi += line.ipi; icms += line.icms; priced++;
    if (rateApi(offer.icms_rate) === null || rateApi(offer.ipi_rate) === null) undeclared++;
  }
  const freight = priced ? moneyCents(quote.freight) : 0n;
  const discount = priced ? moneyCents(quote.discount) : 0n;
  const other = priced ? moneyCents(quote.other) : 0n;
  const total = base + ipi + freight + other - discount;
  return {base, ipi, icms, freight, discount, other, total, priced, requested, undeclared,
    complete: requested > 0 && priced === requested && total >= 0n};
}
