import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { ComplianceService } from './compliance.service';

@Controller('compliance')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class ComplianceController {
  constructor(private readonly service: ComplianceService) {}

  @Get('kyc-threshold')
  @RequirePermission('vezne.receipt.create')
  async getThreshold() {
    return { amount: await this.service.getKycThresholdIqd(), currencyCode: 'IQD' };
  }

  @Post('kyc-threshold')
  @RequirePermission('admin.systemSettings')
  async setThreshold(@Body('amount') amount: number) {
    return { amount: await this.service.setKycThresholdIqd(Number(amount)), currencyCode: 'IQD' };
  }

  @Get('watchlist')
  @RequirePermission('vezne.view')
  listWatchlist() {
    return this.service.listWatchlist();
  }

  @Post('watchlist')
  @RequirePermission('admin.systemSettings')
  createWatchlist(
    @Body()
    body: { fullName: string; aliases?: string; listSource?: string; notes?: string },
  ) {
    return this.service.createWatchlist(body);
  }

  @Patch('watchlist/:id')
  @RequirePermission('admin.systemSettings')
  setActive(@Param('id') id: string, @Body('active') active: boolean) {
    return this.service.setWatchlistActive(id, Boolean(active));
  }

  @Get('screen')
  @RequirePermission('vezne.view')
  screen(@Query('name') name: string) {
    return this.service.screen(name ?? '');
  }
}
