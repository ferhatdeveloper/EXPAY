import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { BranchAccessGuard } from '../../common/guards/branch-access.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUser } from '@doviz/shared';
import { ArbitrageService } from './arbitrage.service';

@Controller('arbitrage')
@UseGuards(JwtAuthGuard, PermissionGuard, BranchAccessGuard)
export class ArbitrageController {
  constructor(private readonly service: ArbitrageService) {}

  @Get()
  @RequirePermission('vezne.list')
  list(@Query('branchId') branchId: string) {
    return this.service.list(branchId);
  }

  @Post('quote')
  @RequirePermission('vezne.receipt.create')
  quote(
    @Body()
    body: { branchId: string; fromCurrency: string; toCurrency: string; fromAmount: number },
  ) {
    return this.service.quote(body.branchId, body.fromCurrency, body.toCurrency, Number(body.fromAmount));
  }

  @Post()
  @RequirePermission('vezne.receipt.create')
  create(
    @Body()
    body: {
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
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.create(body, user);
  }
}
