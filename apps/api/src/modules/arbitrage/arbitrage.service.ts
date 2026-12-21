import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '@doviz/shared';
import { assertBranchCurrencyCanPay } from '../cash/cash-balance.guard';
import {
  assertBusinessDayOpen,
  assertDrawerCanPay,
  requireOpenCurrencyDrawer,
} from '../cash/drawer-ops.guard';
import { ComplianceService } from '../compliance/compliance.service';

const METALS = new Set(['XAU', 'XAG']);

@Injectable()
export class ArbitrageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
  ) {}

  list(branchId: string) {
    return this.prisma.arbitrageDeal.findMany({
      where: { branchId, deletedAt: null },
      orderBy: { dealDate: 'desc' },
      take: 100,
    });
  }

  async quote(branchId: string, fromCurrency: string, toCurrency: string, fromAmount: number) {
    this.assertPair(fromCurrency, toCurrency, fromAmount);
    const fromRate = await this.buyRate(branchId, fromCurrency);
    const toRate = await this.sellRate(branchId, toCurrency);
    const iqdEquivalent = +(fromAmount * fromRate).toFixed(4);
    const toAmount = +(iqdEquivalent / toRate).toFixed(4);
    const crossRate = +(fromRate / toRate).toFixed(8);
    return { fromCurrency, toCurrency, fromAmount, toAmount, fromRate, toRate, crossRate, iqdEquivalent };
  }

  async create(
    input: {
      branchId: string;
      fromCurrency: string;
      toCurrency: string;
      fromAmount: number;
      toAmount?: number;
      customerId?: string;
      customerName?: string;
      idType?: string;
      idNumber?: string;
      description?: string;
    },
    user: AuthUser,
  ) {
    const quoted = await this.quote(
      input.branchId,
      input.fromCurrency,
      input.toCurrency,
      Number(input.fromAmount),
    );
    const toAmount = input.toAmount && input.toAmount > 0 ? Number(input.toAmount) : quoted.toAmount;
    if (!(toAmount > 0)) throw new BadRequestException('Karşı tutar sıfırdan büyük olmalıdır');

    await this.compliance.assertPartyAllowed({
      names: [input.customerName],
      iqdAmount: quoted.iqdEquivalent,
      idType: input.idType,
      idNumber: input.idNumber,
      customerId: input.customerId,
    });

    return this.prisma.$transaction(async (tx) => {
      await assertBusinessDayOpen(tx, input.branchId);
      const fromDrawer = await requireOpenCurrencyDrawer(tx, input.branchId, input.fromCurrency);
      const toDrawer = await requireOpenCurrencyDrawer(tx, input.branchId, input.toCurrency);

      const fromAccount = await tx.cashAccount.findFirst({
        where: { branchId: input.branchId, currencyCode: input.fromCurrency, deletedAt: null },
      });
      const toAccount = await tx.cashAccount.findFirst({
        where: { branchId: input.branchId, currencyCode: input.toCurrency, deletedAt: null },
      });
      if (!fromAccount || !toAccount) {
        throw new BadRequestException('Arbitraj için her iki dövizin kasası tanımlı olmalıdır');
      }

      await assertBranchCurrencyCanPay(tx, {
        branchId: input.branchId,
        currencyCode: input.toCurrency,
        amount: toAmount,
      });
      await assertDrawerCanPay(tx as never, {
        branchId: input.branchId,
        drawerId: toDrawer.id,
        currencyCode: input.toCurrency,
        amount: toAmount,
      });

      const count = await tx.arbitrageDeal.count({ where: { branchId: input.branchId } });
      const dealNo = `A-${input.fromCurrency}${input.toCurrency}-${String(count + 1).padStart(5, '0')}`;
      const deal = await tx.arbitrageDeal.create({
        data: {
          branchId: input.branchId,
          userId: user.id,
          dealNo,
          fromCurrency: input.fromCurrency,
          toCurrency: input.toCurrency,
          fromAmount: input.fromAmount,
          toAmount,
          fromRate: quoted.fromRate,
          toRate: quoted.toRate,
          crossRate: quoted.crossRate,
          iqdEquivalent: quoted.iqdEquivalent,
          customerId: input.customerId,
          customerName: input.customerName,
          idType: input.idType,
          idNumber: input.idNumber,
          description: input.description,
          status: 'POSTED',
        },
      });

      await tx.cashTransaction.create({
        data: {
          branchId: input.branchId,
          cashAccountId: fromAccount.id,
          cashDrawerId: fromDrawer.id,
          currencyCode: input.fromCurrency,
          debit: input.fromAmount,
          credit: 0,
          description: `Arbitraj alış ${dealNo}`,
          refType: 'ARBITRAGE',
          refId: deal.id,
        },
      });
      await tx.cashTransaction.create({
        data: {
          branchId: input.branchId,
          cashAccountId: toAccount.id,
          cashDrawerId: toDrawer.id,
          currencyCode: input.toCurrency,
          debit: 0,
          credit: toAmount,
          description: `Arbitraj satış ${dealNo}`,
          refType: 'ARBITRAGE',
          refId: deal.id,
        },
      });
      return deal;
    });
  }

  private assertPair(fromCurrency: string, toCurrency: string, fromAmount: number) {
    if (!fromCurrency || !toCurrency) throw new BadRequestException('Döviz çifti zorunludur');
    if (fromCurrency === toCurrency) throw new BadRequestException('Arbitraj için iki farklı döviz gerekir');
    if (fromCurrency === 'IQD' || toCurrency === 'IQD') {
      throw new BadRequestException('IQD karşılığı vezne fişi ile yapılır; arbitraj döviz-dövizdir');
    }
    if (METALS.has(fromCurrency) || METALS.has(toCurrency)) {
      throw new BadRequestException('Maden işlemi altın tezgâhından yapılır');
    }
    if (!(fromAmount > 0)) throw new BadRequestException('Tutar sıfırdan büyük olmalıdır');
  }

  private async buyRate(branchId: string, currencyCode: string) {
    const rate = await this.latestRate(branchId, currencyCode);
    return Number(rate.buyRate);
  }

  private async sellRate(branchId: string, currencyCode: string) {
    const rate = await this.latestRate(branchId, currencyCode);
    return Number(rate.sellRate);
  }

  private async latestRate(branchId: string, currencyCode: string) {
    const rate = await this.prisma.exchangeRate.findFirst({
      where: { branchId, currencyCode, rateType: 'FREE', deletedAt: null },
      orderBy: { effectiveAt: 'desc' },
    });
    if (!rate) throw new NotFoundException(`${currencyCode} için aktif kur yok`);
    return rate;
  }
}
