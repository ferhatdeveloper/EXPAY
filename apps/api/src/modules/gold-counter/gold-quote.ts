export type QuoteCurrency = 'IQD' | 'TRY';

export function resolveQuoteCurrency(input: {
  country?: string | null;
  baseCurrency?: string | null;
}): QuoteCurrency {
  const country = String(input.country || '').toUpperCase();
  const base = String(input.baseCurrency || '').toUpperCase();
  if (country === 'TR') return 'TRY';
  if (base === 'TRY' && country !== 'IQ') return 'TRY';
  return 'IQD';
}

export function isQuoteCurrency(value: string | null | undefined): value is QuoteCurrency {
  return value === 'IQD' || value === 'TRY';
}

export function cashDigits(currency: string | null | undefined): number {
  return String(currency || '').toUpperCase() === 'TRY' ? 2 : 0;
}

export function roundCashAmount(amount: number, currency: string | null | undefined): number {
  const digits = cashDigits(currency);
  const factor = 10 ** digits;
  return Math.round((Number(amount) || 0) * factor) / factor;
}
