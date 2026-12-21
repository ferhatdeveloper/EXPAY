import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient, Prisma } from '@prisma/client';
import { registerCashSufficiencyMiddleware } from './cash-sufficiency.middleware';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      log: [
        { emit: 'event', level: 'warn' },
        { emit: 'event', level: 'error' },
      ],
    });
    registerCashSufficiencyMiddleware(this);
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Prisma connected');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * Runs a callback inside a Prisma transaction and returns its result.
   */
  async runInTransaction<T>(fn: (tx: PrismaService) => Promise<T>): Promise<T> {
    return this.$transaction(fn as never) as Promise<T>;
  }
}

/**
 * Recursively converts Prisma Decimal and bigint values to plain JS numbers
 * so that JSON.stringify() emits numbers (not strings) — required for the
 * frontend to call .toFixed() / arithmetic without runtime errors.
 */
export function normalizeDecimals<T>(value: T): T {
  if (value === null || value === undefined) return value;
  // Date → ISO string (JSON serialization fix; client sees [object Object] otherwise)
  if (value instanceof Date) return value.toISOString() as unknown as T;
  // Prisma 7 Decimal type check
  if (value && typeof value === 'object' && 'toFixed' in (value as object) && typeof (value as { toFixed?: unknown }).toFixed === 'function') {
    // Looks like a Decimal
    return Number(String(value)) as unknown as T;
  }
  if (typeof value === 'bigint') return Number(value) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => normalizeDecimals(v)) as unknown as T;
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = normalizeDecimals(v);
    }
    return out as T;
  }
  return value;
}
