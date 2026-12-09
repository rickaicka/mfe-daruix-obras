import { describe, expect, it } from 'vitest';
import { lineAmounts, moneyCents, rateValid, rateApi, quoteAmounts } from './order-calculation';
describe('Cálculo financeiro de OC', () => {
  it('reproduz ICMS incluso e IPI adicional do SGO', () => {
    const line = lineAmounts('1', '238500', null, '12', '3.25');
    expect(line.icms).toBe(2862000n);
    expect(line.ipi).toBe(775125n);
    expect(line.total).toBe(24625125n);
  });
  it('arredonda por item e preserva período', () => {
    expect(lineAmounts('3', '1.005', null, '0', '50').total).toBe(453n);
    expect(lineAmounts('2', '100', 3, '18', '5').total).toBe(63000n);
    expect(moneyCents('3.50')).toBe(350n);
    expect(rateValid('100,0001')).toBe(false);
    expect(rateValid('3,25')).toBe(true);
  });
});

describe('Comparação de propostas completas', () => {
  const items = [{id: 1, quantity: '100', period: null}, {id: 2, quantity: '1', period: null}];
  const quote = {offers: [{item_id: 1, unit_price: '100', ipi_rate: '5', icms_rate: '18', selected: true},
    {item_id: 2, unit_price: '1', ipi_rate: null, icms_rate: '0', selected: false}], freight: '300', discount: '50', other: '10'};
  it('distingue alíquota não informada de zero', () => {
    expect(rateApi('')).toBeNull(); expect(rateApi('0')).toBe('0');
    expect(quoteAmounts(items, quote).undeclared).toBe(1);
  });
  it('compara custo completo e prevê OC selecionada', () => {
    const all = quoteAmounts(items, quote), selected = quoteAmounts(items, quote, true);
    expect(all.complete).toBe(true); expect(all.total).toBe(1076100n);
    expect(selected.total).toBe(1076000n); expect(selected.requested).toBe(1);
  });
  it('não classifica proposta parcial, preço inválido ou quantidade insuficiente como completa', () => {
    expect(quoteAmounts(items, {...quote, offers: quote.offers.slice(0, 1)}).complete).toBe(false);
    expect(quoteAmounts(items, {...quote, offers: [{...quote.offers[0], available_quantity: '1'}, quote.offers[1]]}).complete).toBe(false);
    expect(quoteAmounts(items, {...quote, offers: [{...quote.offers[0], unit_price: 'abc'}, quote.offers[1]]}).complete).toBe(false);
  });
});
