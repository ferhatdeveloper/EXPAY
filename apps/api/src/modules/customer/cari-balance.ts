export function signedCariAmount(direction: string, amount: unknown): number {
  const abs = Math.abs(Number(amount) || 0);
  return direction === 'DEBIT' ? -abs : abs;
}

export function signedForeignAmount(direction: string, foreignAmount: unknown): number {
  const raw = Number(foreignAmount) || 0;
  if (raw < 0) return raw;
  return signedCariAmount(direction, raw);
}
