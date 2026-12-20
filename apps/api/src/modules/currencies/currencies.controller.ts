import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ensureAuditReason } from '../../common/guards/audit-context.middleware';
import { CreateCurrencySchema } from '@doviz/shared';
import { CurrenciesService } from './currencies.service';

@Controller('currencies')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class CurrenciesController {
  constructor(private readonly currencies: CurrenciesService) {}

  @Get()
  @RequirePermission('rate.definition')
  list(@Query('active') active?: string) {
    return this.currencies.list(active === undefined ? undefined : active === 'true');
  }

  @Get(':code')
  @RequirePermission('rate.definition')
  get(@Param('code') code: string) {
    return this.currencies.get(code);
  }

  @Post()
  @RequirePermission('rate.definition')
  create(@Body(new ZodValidationPipe(CreateCurrencySchema)) input: any) {
    return this.currencies.create(input as never);
  }

  @Patch(':code')
  @RequirePermission('rate.definition')
  update(
    @Param('code') code: string,
    @Body(new ZodValidationPipe(CreateCurrencySchema.partial())) input: any,
  ) {
    return this.currencies.update(code, input as never);
  }

  /**
   * Soft delete: aktif=false. Audit reason header veya body.auditReason zorunlu.
   */
  @Delete(':code')
  @RequirePermission('rate.definition')
  remove(@Param('code') code: string, @Req() req: Request) {
    const reason = ensureAuditReason(
      (req.headers['x-audit-reason'] as string) ||
        (req.body as { auditReason?: string } | undefined)?.auditReason,
    );
    return this.currencies.softDelete(code, reason);
  }

  /**
   * Pasif bir para birimini tekrar aktif eder.
   */
  @Post(':code/reactivate')
  @RequirePermission('rate.definition')
  reactivate(@Param('code') code: string) {
    return this.currencies.reactivate(code);
  }

  /**
   * Hard delete: kalıcı silme. Sadece hiç kullanılmamış para birimleri için.
   * Audit reason zorunlu.
   */
  @Delete(':code/hard')
  @RequirePermission('rate.definition')
  hardDelete(@Param('code') code: string, @Req() req: Request) {
    const reason = ensureAuditReason(
      (req.headers['x-audit-reason'] as string) ||
        (req.body as { auditReason?: string } | undefined)?.auditReason,
    );
    return this.currencies.hardDelete(code, reason);
  }
}