import { roundCashAmount } from './gold-quote';

export type PurchaseLineInput = {
  quantity?: number | null;
  grams?: number | null;
  unitCost: number;
  piece: boolean;
};

export function purchaseLineAmount(input: PurchaseLineInput, currency: string): number {
  const unitCost = Number(input.unitCost) || 0;
  const qty = input.piece ? Number(input.quantity) || 0 : Number(input.grams) || 0;
  return roundCashAmount(qty * unitCost, currency);
}

export function invoiceTotals(
  lineAmounts: number[],
  paidAmount: number,
  currency: string,
): { totalAmount: number; paidAmount: number; unpaidAmount: number } {
  const totalAmount = roundCashAmount(
    lineAmounts.reduce((sum, value) => sum + (Number(value) || 0), 0),
    currency,
  );
  const paid = roundCashAmount(Math.max(0, Number(paidAmount) || 0), currency);
  if (paid - totalAmount > 0.00005) {
    throw new Error('Ödenen tutar fatura toplamını aşamaz');
  }
  return {
    totalAmount,
    paidAmount: paid,
    unpaidAmount: roundCashAmount(totalAmount - paid, currency),
  };
}

export function applyPurchasePayment(
  unpaidAmount: number,
  paymentAmount: number,
  currency: string,
): { paidDelta: number; unpaidAmount: number } {
  const unpaid = roundCashAmount(unpaidAmount, currency);
  const pay = roundCashAmount(paymentAmount, currency);
  if (!(pay > 0)) throw new Error('Ödeme tutarı sıfırdan büyük olmalıdır');
  if (pay - unpaid > 0.00005) throw new Error('Ödeme açık borçtan fazla olamaz');
  return {
    paidDelta: pay,
    unpaidAmount: roundCashAmount(unpaid - pay, currency),
  };
}

/** Cari bakiyede toptancı alacağı pozitif tutulur. */
export function wholesalerOutstanding(balance: number, currency = 'IQD'): number {
  return Math.max(0, roundCashAmount(Number(balance) || 0, currency));
}
