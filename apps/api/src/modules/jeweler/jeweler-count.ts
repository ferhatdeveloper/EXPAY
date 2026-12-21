export type CountTarget = {
  piece: boolean;
  countedQty: number;
  countedGrams: number;
};

export function countAdjustTarget(line: CountTarget): { quantity?: number; grams?: number } {
  if (line.piece) return { quantity: Number(line.countedQty) || 0 };
  return { grams: Number(line.countedGrams) || 0 };
}

export function countHasDiff(
  piece: boolean,
  systemQty: number,
  systemGrams: number,
  countedQty: number,
  countedGrams: number,
): boolean {
  if (piece) return Math.abs(Number(systemQty) - Number(countedQty)) > 0.00005;
  return Math.abs(Number(systemGrams) - Number(countedGrams)) > 0.00005;
}

export function fireGramsOfJob(gramsIn: number, gramsOut?: number | null): number {
  const incoming = Number(gramsIn) || 0;
  const outgoing = gramsOut == null ? incoming : Number(gramsOut);
  if (!(outgoing >= 0) || outgoing > incoming) {
    throw new Error('Çıkan gram giriş gramından büyük olamaz');
  }
  return +(incoming - outgoing).toFixed(4);
}
