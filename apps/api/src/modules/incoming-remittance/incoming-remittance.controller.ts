import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { BranchAccessGuard } from '../../common/guards/branch-access.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUser } from '@doviz/shared';
import { IncomingRemittanceService } from './incoming-remittance.service';

@Controller('incoming-remittance')
@UseGuards(JwtAuthGuard, PermissionGuard, BranchAccessGuard)
export class IncomingRemittanceController {
  constructor(private readonly service: IncomingRemittanceService) {}

  @Get('correspondents')
  @RequirePermission('transfer.view')
  correspondents(@Query('branchId') branchId: string) {
    return this.service.listCorrespondents(branchId);
  }

  @Post('correspondents')
  @RequirePermission('transfer.manage')
  createCorrespondent(
    @Body() body: { branchId: string; code: string; name: string; phone?: string; notes?: string },
  ) {
    return this.service.createCorrespondent(body);
  }

  @Get()
  @RequirePermission('transfer.view')
  list(@Query('branchId') branchId: string, @Query('status') status?: string) {
    return this.service.list(branchId, status);
  }

  @Post()
  @RequirePermission('transfer.create')
  receive(
    @Body()
    body: {
      branchId: string;
      correspondentId: string;
      currencyCode: string;
      amount: number;
      beneficiaryName: string;
      beneficiaryPhone?: string;
      senderName?: string;
      idType?: string;
      idNumber?: string;
      notes?: string;
    },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.receive(body, user);
  }

  @Post(':id/payout')
  @RequirePermission('transfer.payout')
  payout(
    @Param('id') id: string,
    @Body() body: { pickupCode: string; idType?: string; idNumber?: string },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.payout(id, body.pickupCode, user, body.idType, body.idNumber);
  }

  @Post(':id/cancel')
  @RequirePermission('transfer.cancel')
  cancel(@Param('id') id: string, @Body('reason') reason: string) {
    return this.service.cancel(id, reason ?? '');
  }
}
