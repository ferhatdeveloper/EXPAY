import { fineGramsOf } from './gold-pricing';

export type CatalogStockSnapshot = {
  piece: boolean;
  unitGrams: number | null;
  stockQty: number;
  stockGrams: number;
  purity: number;
};

export type CatalogStockDelta = {
  quantity: number;
  grams: number;
  fineGrams: number;
  stockQty: number;
  stockGrams: number;
};

function round4(value: number): number {
  return +Number(value).toFixed(4);
}

export function catalogSaleNeed(product: CatalogStockSnapshot, quantity: number, grams: number) {
  if (product.piece) {
    const qty = Number(quantity) || 0;
    const unit = Number(product.unitGrams) || 0;
    return {
      quantity: round4(qty),
      grams: round4(unit > 0 ? unit * qty : grams),
    };
  }
  return {
    quantity: 1,
    grams: round4(grams),
  };
}

export function assertCatalogStockAvailable(
  product: CatalogStockSnapshot,
  quantity: number,
  grams: number,
): void {
  const need = catalogSaleNeed(product, quantity, grams);
  if (product.piece) {
    if (!(need.quantity > 0)) throw new Error('Adet sıfırdan büyük olmalıdır');
    if (need.quantity - product.stockQty > 0.00005) {
      throw new Error(
        `Ürün stoğu yetersiz. Gerekli ${need.quantity} adet, mevcut ${Math.max(product.stockQty, 0)} adet.`,
      );
    }
    return;
  }
  if (!(need.grams > 0)) throw new Error('Gram sıfırdan büyük olmalıdır');
  if (need.grams - product.stockGrams > 0.00005) {
    throw new Error(
      `Ürün stoğu yetersiz. Gerekli ${need.grams} g, mevcut ${Math.max(product.stockGrams, 0)} g.`,
    );
  }
}

export function applyCatalogStockIn(
  product: CatalogStockSnapshot,
  input: { quantity?: number; grams?: number },
): CatalogStockDelta {
  if (product.piece) {
    const quantity = Number(input.quantity) || 0;
    const unit = Number(product.unitGrams) || 0;
    if (!(quantity > 0) || !(unit > 0)) {
      throw new Error('Adetli üründe stok girişi için adet ve birim gram gerekli');
    }
    const grams = round4(unit * quantity);
    return {
      quantity: round4(quantity),
      grams,
      fineGrams: fineGramsOf(grams, product.purity),
      stockQty: round4(product.stockQty + quantity),
      stockGrams: round4(product.stockGrams + grams),
    };
  }
  const grams = Number(input.grams) || 0;
  if (!(grams > 0)) throw new Error('Gramajlı üründe stok girişi için gram gerekli');
  return {
    quantity: 1,
    grams: round4(grams),
    fineGrams: fineGramsOf(grams, product.purity),
    stockQty: round4(product.stockQty + grams),
    stockGrams: round4(product.stockGrams + grams),
  };
}

export function applyCatalogStockOut(
  product: CatalogStockSnapshot,
  quantity: number,
  grams: number,
): CatalogStockDelta {
  assertCatalogStockAvailable(product, quantity, grams);
  const need = catalogSaleNeed(product, quantity, grams);
  if (product.piece) {
    return {
      quantity: need.quantity,
      grams: need.grams,
      fineGrams: fineGramsOf(need.grams, product.purity),
      stockQty: round4(product.stockQty - need.quantity),
      stockGrams: round4(product.stockGrams - need.grams),
    };
  }
  return {
    quantity: 1,
    grams: need.grams,
    fineGrams: fineGramsOf(need.grams, product.purity),
    stockQty: round4(Math.max(product.stockQty - need.grams, 0)),
    stockGrams: round4(product.stockGrams - need.grams),
  };
}

export function applyCatalogStockAdjust(
  product: CatalogStockSnapshot,
  input: { quantity?: number; grams?: number },
): CatalogStockDelta & { direction: 'IN' | 'OUT' | 'NONE' } {
  const current = product.piece ? product.stockQty : product.stockGrams;
  const target = Number(product.piece ? input.quantity : input.grams);
  if (!Number.isFinite(target) || target < 0) {
    throw new Error('Stok düzeltmesi sıfır veya daha büyük olmalıdır');
  }
  const delta = round4(target - current);
  if (Math.abs(delta) <= 0.00005) {
    return {
      quantity: 0,
      grams: 0,
      fineGrams: 0,
      stockQty: round4(product.stockQty),
      stockGrams: round4(product.stockGrams),
      direction: 'NONE',
    };
  }
  if (delta > 0) {
    const next = applyCatalogStockIn(
      product,
      product.piece ? { quantity: delta } : { grams: delta },
    );
    return { ...next, direction: 'IN' };
  }
  const next = applyCatalogStockOut(
    product,
    product.piece ? -delta : 1,
    product.piece ? round4((Number(product.unitGrams) || 0) * -delta) : -delta,
  );
  return { ...next, direction: 'OUT' };
}

export function applyCatalogStockRestore(
  product: CatalogStockSnapshot,
  quantity: number,
  grams: number,
): CatalogStockDelta {
  if (product.piece) {
    const qty = Number(quantity) || 0;
    const unit = Number(product.unitGrams) || 0;
    const restoredGrams = round4(unit > 0 ? unit * qty : grams);
    return {
      quantity: round4(qty),
      grams: restoredGrams,
      fineGrams: fineGramsOf(restoredGrams, product.purity),
      stockQty: round4(product.stockQty + qty),
      stockGrams: round4(product.stockGrams + restoredGrams),
    };
  }
  const restoredGrams = round4(grams);
  return {
    quantity: 1,
    grams: restoredGrams,
    fineGrams: fineGramsOf(restoredGrams, product.purity),
    stockQty: round4(product.stockQty + restoredGrams),
    stockGrams: round4(product.stockGrams + restoredGrams),
  };
}
