import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { startOfDayInBranch } from '../../common/utils/date.util';

function xmlEscape(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

@Injectable()
export class ExchangeXmlService {
  constructor(private readonly prisma: PrismaService) {}

  async dailyXml(branchId: string, dateYmd: string): Promise<string> {
    if (!branchId) throw new BadRequestException('branchId zorunludur');
    const day = dateYmd?.slice(0, 10);
    if (!day) throw new BadRequestException('date zorunludur');
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { code: true, name: true, country: true, timezone: true },
    });
    if (!branch) throw new BadRequestException('Şube bulunamadı');
    const start = startOfDayInBranch(branch, new Date(`${day}T12:00:00.000Z`));
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

    const [receipts, arbitrage, gold] = await Promise.all([
      this.prisma.vezneReceipt.findMany({
        where: {
          branchId,
          deletedAt: null,
          status: { in: ['POSTED', 'CORRECTED'] },
          receiptDate: { gte: start, lt: end },
        },
        orderBy: { receiptDate: 'asc' },
      }),
      this.prisma.arbitrageDeal.findMany({
        where: { branchId, deletedAt: null, status: 'POSTED', dealDate: { gte: start, lt: end } },
        orderBy: { dealDate: 'asc' },
      }),
      this.prisma.goldCounterDeal.findMany({
        where: { branchId, deletedAt: null, status: 'POSTED', dealDate: { gte: start, lt: end } },
        orderBy: { dealDate: 'asc' },
      }),
    ]);

    const receiptXml = receipts
      .map(
        (r) => `    <Receipt no="${xmlEscape(r.receiptNo)}" type="${xmlEscape(r.receiptType)}" currency="${xmlEscape(r.currencyCode)}" foreignAmount="${xmlEscape(r.foreignAmount)}" rate="${xmlEscape(r.rate)}" iqdAmount="${xmlEscape(r.tryAmount)}" customer="${xmlEscape(r.customerName)}" idType="${xmlEscape(r.idType)}" idNumber="${xmlEscape(r.idNumber)}" at="${xmlEscape(r.receiptDate.toISOString())}" />`,
      )
      .join('\n');
    const arbXml = arbitrage
      .map(
        (d) => `    <Arbitrage no="${xmlEscape(d.dealNo)}" from="${xmlEscape(d.fromCurrency)}" to="${xmlEscape(d.toCurrency)}" fromAmount="${xmlEscape(d.fromAmount)}" toAmount="${xmlEscape(d.toAmount)}" iqdEquivalent="${xmlEscape(d.iqdEquivalent)}" customer="${xmlEscape(d.customerName)}" at="${xmlEscape(d.dealDate.toISOString())}" />`,
      )
      .join('\n');
    const goldXml = gold
      .map(
        (d) => `    <GoldDeal no="${xmlEscape(d.dealNo)}" type="${xmlEscape(d.dealType)}" kind="${xmlEscape(d.dealKind)}" product="${xmlEscape(d.productKind)}" metal="${xmlEscape(d.metalCode)}" quantity="${xmlEscape(d.quantity)}" grams="${xmlEscape(d.grams)}" purity="${xmlEscape(d.purity)}" fireGrams="${xmlEscape(d.fireGrams)}" fineGrams="${xmlEscape(d.fineGrams)}" ratePerGram="${xmlEscape(d.ratePerGram)}" laborIqd="${xmlEscape(d.laborIqd)}" iqdAmount="${xmlEscape(d.iqdAmount)}" customer="${xmlEscape(d.customerName)}" at="${xmlEscape(d.dealDate.toISOString())}" />`,
      )
      .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<BureauExchangeReport version="1" generatedAt="${new Date().toISOString()}">
  <Branch code="${xmlEscape(branch.code)}" name="${xmlEscape(branch.name)}" country="${xmlEscape(branch.country)}" />
  <BusinessDate>${xmlEscape(day)}</BusinessDate>
  <Receipts count="${receipts.length}">
${receiptXml}
  </Receipts>
  <ArbitrageDeals count="${arbitrage.length}">
${arbXml}
  </ArbitrageDeals>
  <GoldDeals count="${gold.length}">
${goldXml}
  </GoldDeals>
</BureauExchangeReport>
`;
  }

  async receiptXml(receiptId: string): Promise<string> {
    const r = await this.prisma.vezneReceipt.findFirst({
      where: { id: receiptId, deletedAt: null },
      include: { branch: { select: { code: true, name: true } } },
    });
    if (!r) throw new BadRequestException('Fiş bulunamadı');
    return `<?xml version="1.0" encoding="UTF-8"?>
<ExchangeDocument version="1" kind="COUNTER_RECEIPT">
  <Branch code="${xmlEscape(r.branch.code)}" name="${xmlEscape(r.branch.name)}" />
  <Receipt no="${xmlEscape(r.receiptNo)}" type="${xmlEscape(r.receiptType)}" status="${xmlEscape(r.status)}" />
  <Currency code="${xmlEscape(r.currencyCode)}" foreignAmount="${xmlEscape(r.foreignAmount)}" rate="${xmlEscape(r.rate)}" iqdAmount="${xmlEscape(r.tryAmount)}" />
  <Customer name="${xmlEscape(r.customerName)}" idType="${xmlEscape(r.idType)}" idNumber="${xmlEscape(r.idNumber)}" />
  <PostedAt>${xmlEscape((r.postedAt ?? r.receiptDate).toISOString())}</PostedAt>
</ExchangeDocument>
`;
  }
}
