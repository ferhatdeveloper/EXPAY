type Lot = { qty: number; unitCost: number };

export type FifoEvent = {
  currencyCode: string;
  kind: 'IN' | 'OUT';
  qty: number;
  iqdAmount: number;
  at: Date;
  ref: string;
  countProfit?: boolean;
};

export type FifoCurrencyResult = {
  currency: string;
  buyQty: number;
  sellQty: number;
  buyIqd: number;
  sellIqd: number;
  costOfSold: number;
  realizedProfit: number;
  remainingQty: number;
  remainingCost: number;
  unmatchedSellQty: number;
};

export function computeFifoProfit(events: FifoEvent[]): FifoCurrencyResult[] {
  const by = new Map<string, { lots: Lot[]; result: FifoCurrencyResult }>();
  const bucket = (currency: string) => {
    let row = by.get(currency);
    if (!row) {
      row = {
        lots: [],
        result: {
          currency,
          buyQty: 0,
          sellQty: 0,
          buyIqd: 0,
          sellIqd: 0,
          costOfSold: 0,
          realizedProfit: 0,
          remainingQty: 0,
          remainingCost: 0,
          unmatchedSellQty: 0,
        },
      };
      by.set(currency, row);
    }
    return row;
  };

  const ordered = [...events].sort((a, b) => a.at.getTime() - b.at.getTime());
  for (const ev of ordered) {
    if (!(ev.qty > 0)) continue;
    const row = bucket(ev.currencyCode);
    if (ev.kind === 'IN') {
      const unitCost = ev.iqdAmount / ev.qty;
      row.lots.push({ qty: ev.qty, unitCost });
      row.result.buyQty += ev.qty;
      row.result.buyIqd += ev.iqdAmount;
      continue;
    }
    const countProfit = ev.countProfit !== false;
    if (countProfit) {
      row.result.sellQty += ev.qty;
      row.result.sellIqd += ev.iqdAmount;
    }
    let left = ev.qty;
    let cost = 0;
    while (left > 0.0000001 && row.lots.length) {
      const lot = row.lots[0];
      const take = Math.min(lot.qty, left);
      cost += take * lot.unitCost;
      lot.qty -= take;
      left -= take;
      if (lot.qty <= 0.0000001) row.lots.shift();
    }
    if (countProfit) {
      if (left > 0.0000001) {
        row.result.unmatchedSellQty += left;
      }
      row.result.costOfSold += cost;
      const coveredQty = ev.qty - Math.max(left, 0);
      const coveredProceeds = ev.qty > 0 ? ev.iqdAmount * (coveredQty / ev.qty) : 0;
      row.result.realizedProfit += coveredProceeds - cost;
    }
  }

  return [...by.values()].map(({ lots, result }) => {
    result.remainingQty = lots.reduce((s, l) => s + l.qty, 0);
    result.remainingCost = lots.reduce((s, l) => s + l.qty * l.unitCost, 0);
    result.buyQty = round4(result.buyQty);
    result.sellQty = round4(result.sellQty);
    result.buyIqd = round4(result.buyIqd);
    result.sellIqd = round4(result.sellIqd);
    result.costOfSold = round4(result.costOfSold);
    result.realizedProfit = round4(result.realizedProfit);
    result.remainingQty = round4(result.remainingQty);
    result.remainingCost = round4(result.remainingCost);
    result.unmatchedSellQty = round4(result.unmatchedSellQty);
    return result;
  });
}

function round4(n: number) {
  return Number(n.toFixed(4));
}
