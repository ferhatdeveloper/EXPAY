/** Sıfır bakiyeli kasa hesabı ve kapalı çekmece. Açılış tutarı yazılmaz. */
export async function ensureCurrencyTill(
  tx: {
    cashAccount: {
      findFirst: (args: any) => Promise<any>;
      create: (args: any) => Promise<any>;
    };
    cashDrawer: {
      findFirst: (args: any) => Promise<any>;
      create: (args: any) => Promise<any>;
    };
    branch: {
      findUnique: (args: any) => Promise<any>;
    };
  },
  branchId: string,
  currencyCode: string,
): Promise<{ accountId: string; drawerId: string }> {
  const branch = await tx.branch.findUnique({
    where: { id: branchId },
    select: { name: true },
  });
  const branchName = branch?.name ?? 'Şube';

  let account = await tx.cashAccount.findFirst({
    where: { branchId, currencyCode, deletedAt: null },
  });
  if (!account) {
    account = await tx.cashAccount.create({
      data: {
        branchId,
        code: `K-${currencyCode}`,
        name: `${branchName} - ${currencyCode} Kasa`,
        currencyCode,
        active: true,
      },
    });
  }

  let drawer = await tx.cashDrawer.findFirst({
    where: { branchId, code: `D-${currencyCode}`, deletedAt: null },
  });
  if (!drawer) {
    drawer = await tx.cashDrawer.create({
      data: {
        branchId,
        code: `D-${currencyCode}`,
        name: `${branchName} - ${currencyCode} Vezne`,
        status: 'CLOSED',
        openingBalance: 0,
        closingBalance: 0,
      },
    });
  }

  return { accountId: account.id, drawerId: drawer.id };
}
