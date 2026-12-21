import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { ComplianceService } from '../src/modules/compliance/compliance.service';

describe('Kimlik eşiği ve izleme listesi', () => {
  it('eşik üstünde kimlik yoksa reddeder', async () => {
    const prisma = {
      systemSetting: { findUnique: vi.fn(async () => ({ value: { amount: 1000 } })) },
      customer: { findUnique: vi.fn() },
      watchlistEntry: { findMany: vi.fn(async () => []) },
    };
    const svc = new ComplianceService(prisma as never);
    await expect(
      svc.assertPartyAllowed({ names: ['Ali'], iqdAmount: 1500 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('izleme listesindeki adı durdurur', async () => {
    const prisma = {
      systemSetting: { findUnique: vi.fn(async () => null) },
      customer: { findUnique: vi.fn() },
      watchlistEntry: {
        findMany: vi.fn(async () => [
          { fullName: 'Yasakli Kisi', aliases: null, listSource: 'LOCAL', active: true },
        ]),
      },
    };
    const svc = new ComplianceService(prisma as never);
    await expect(
      svc.assertPartyAllowed({
        names: ['Yasakli Kisi'],
        iqdAmount: 10,
        idType: 'ID_CARD',
        idNumber: '1',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
