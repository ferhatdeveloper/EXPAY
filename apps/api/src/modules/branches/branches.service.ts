import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, CreateBranchInput } from '@doviz/shared';

const METAL_CODES = new Set(['XAU', 'XAG']);

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    return this.prisma.branch.findMany({
      where: { deletedAt: null },
      orderBy: { code: 'asc' },
    });
  }

  async listForUser(user: AuthUser) {
    const admin = user.roleCode === 'ADMIN';
    return this.prisma.branch.findMany({
      where: {
        deletedAt: null,
        ...(admin ? {} : { id: { in: user.branchIds ?? [] } }),
      },
      orderBy: { code: 'asc' },
    });
  }

  async get(id: string) {
    const branch = await this.prisma.branch.findFirst({ where: { id, deletedAt: null } });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  async create(input: CreateBranchInput) {
    return this.prisma.$transaction(async (tx) => {
      const country = input.country === 'TR' ? 'TR' : 'IQ';
      const branch = await tx.branch.create({
        data: {
          code: input.code,
          name: input.name,
          address: input.address,
          phone: input.phone,
          active: input.active,
          country,
          timezone: input.timezone || (country === 'TR' ? 'Europe/Istanbul' : 'Asia/Baghdad'),
        },
      });
      await this.provisionCashStructure(tx, branch.id, branch.name, country);
      return branch;
    });
  }

  /** Yeni şubeye sıfır bakiyeli kasa hesapları ve kapalı çekmeceler açar. Açılış tutarı yazılmaz. */
  private async provisionCashStructure(
    tx: {
      currency: PrismaService['currency'];
      cashAccount: PrismaService['cashAccount'];
      cashDrawer: PrismaService['cashDrawer'];
    },
    branchId: string,
    branchName: string,
    country: 'TR' | 'IQ' = 'IQ',
  ) {
    const currencies = await tx.currency.findMany({
      where: { active: true },
      select: { code: true },
      orderBy: { code: 'asc' },
    });
    const codes = currencies
      .map((c) => c.code)
      .filter((code) => !METAL_CODES.has(code));
    const wanted = codes.length ? codes : ['IQD', 'USD', 'EUR'];
    const pivot = country === 'TR' ? 'TRY' : 'IQD';
    if (!wanted.includes(pivot)) wanted.unshift(pivot);
    if (!wanted.includes('IQD')) wanted.unshift('IQD');
    if (!wanted.includes('TRY')) wanted.push('TRY');

    for (const currencyCode of wanted) {
      await tx.cashAccount.create({
        data: {
          branchId,
          code: `K-${currencyCode}`,
          name: `${branchName} - ${currencyCode} Kasa`,
          currencyCode,
          active: true,
        },
      });
      await tx.cashDrawer.create({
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
  }

  async update(id: string, input: { name?: string; address?: string; phone?: string; active?: boolean }) {
    await this.get(id);
    return this.prisma.branch.update({ where: { id }, data: input });
  }

  async softDelete(id: string, reason?: string) {
    await this.get(id);
    // R-12: reason'ı audit context'e set et
    if (reason) {
      this.audit.setReason(reason);
    }
    return this.prisma.branch.update({ where: { id }, data: { deletedAt: new Date(), active: false } });
  }
}