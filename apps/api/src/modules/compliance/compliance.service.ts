import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

const THRESHOLD_KEY = 'compliance.kycThresholdIqd';
const DEFAULT_THRESHOLD_IQD = 5_000_000;

export type PartyCheckInput = {
  names: Array<string | null | undefined>;
  iqdAmount: number;
  idType?: string | null;
  idNumber?: string | null;
  customerId?: string | null;
};

function normalizeName(value: string): string {
  return value
    .toLocaleLowerCase('tr')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function namesMatch(candidate: string, listed: string): boolean {
  if (!candidate || !listed) return false;
  if (candidate === listed) return true;
  if (listed.length >= 5 && candidate.includes(listed)) return true;
  if (candidate.length >= 5 && listed.includes(candidate)) return true;
  return false;
}

@Injectable()
export class ComplianceService {
  constructor(private readonly prisma: PrismaService) {}

  async getKycThresholdIqd(): Promise<number> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: THRESHOLD_KEY } });
    const raw = row?.value as { amount?: number } | number | null;
    const amount = typeof raw === 'number' ? raw : Number(raw?.amount);
    return Number.isFinite(amount) && amount > 0 ? amount : DEFAULT_THRESHOLD_IQD;
  }

  async setKycThresholdIqd(amount: number): Promise<number> {
    if (!(amount > 0)) {
      throw new BadRequestException('Kimlik eşiği sıfırdan büyük olmalıdır');
    }
    await this.prisma.systemSetting.upsert({
      where: { key: THRESHOLD_KEY },
      update: { value: { amount } },
      create: { key: THRESHOLD_KEY, value: { amount } },
    });
    return amount;
  }

  async assertPartyAllowed(input: PartyCheckInput): Promise<void> {
    const names = [...input.names];
    let idType = input.idType ?? null;
    let idNumber = input.idNumber ?? null;

    if (input.customerId) {
      const customer = await this.prisma.customer.findUnique({
        where: { id: input.customerId },
        select: { fullName: true, idType: true, idNumber: true },
      });
      if (customer) {
        names.push(customer.fullName);
        idType = idType ?? customer.idType;
        idNumber = idNumber ?? customer.idNumber;
      }
    }

    await this.assertNamesClear(names);

    const threshold = await this.getKycThresholdIqd();
    if (Number(input.iqdAmount) + 0.00005 >= threshold) {
      if (!idType || !idNumber?.trim()) {
        throw new BadRequestException(
          `Kimlik eşiği aşıldı (${threshold} IQD). Kimlik tipi ve numarası zorunludur.`,
        );
      }
    }
  }

  async assertNamesClear(names: Array<string | null | undefined>): Promise<void> {
    const candidates = names
      .map((n) => (n ? normalizeName(n) : ''))
      .filter((n) => n.length >= 3);
    if (!candidates.length) return;

    const entries = await this.prisma.watchlistEntry.findMany({
      where: { deletedAt: null, active: true },
    });
    for (const entry of entries) {
      const listed = [entry.fullName, ...(entry.aliases ?? '').split(',')]
        .map((n) => normalizeName(n))
        .filter(Boolean);
      for (const listedName of listed) {
        for (const candidate of candidates) {
          if (namesMatch(candidate, listedName)) {
            throw new BadRequestException(
              `İşlem durduruldu: "${entry.fullName}" izleme listesinde. Kayıt kaynağı: ${entry.listSource}.`,
            );
          }
        }
      }
    }
  }

  listWatchlist() {
    return this.prisma.watchlistEntry.findMany({
      where: { deletedAt: null },
      orderBy: { fullName: 'asc' },
    });
  }

  async createWatchlist(input: {
    fullName: string;
    aliases?: string;
    listSource?: string;
    notes?: string;
  }) {
    const fullName = input.fullName?.trim();
    if (!fullName) throw new BadRequestException('Ad zorunludur');
    return this.prisma.watchlistEntry.create({
      data: {
        fullName,
        aliases: input.aliases?.trim() || null,
        listSource: input.listSource?.trim() || 'LOCAL',
        notes: input.notes?.trim() || null,
        active: true,
      },
    });
  }

  async setWatchlistActive(id: string, active: boolean) {
    const row = await this.prisma.watchlistEntry.findFirst({ where: { id, deletedAt: null } });
    if (!row) throw new BadRequestException('İzleme kaydı bulunamadı');
    return this.prisma.watchlistEntry.update({ where: { id }, data: { active } });
  }

  async screen(name: string) {
    try {
      await this.assertNamesClear([name]);
      return { blocked: false, name };
    } catch (err) {
      if (err instanceof BadRequestException) {
        const res = err.getResponse();
        const message =
          typeof res === 'string'
            ? res
            : Array.isArray((res as { message?: unknown }).message)
              ? String((res as { message: string[] }).message[0])
              : String((res as { message?: string }).message ?? err.message);
        return { blocked: true, name, message };
      }
      throw err;
    }
  }
}
