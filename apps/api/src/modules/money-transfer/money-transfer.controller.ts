import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { BranchAccessGuard } from '../../common/guards/branch-access.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUser } from '@doviz/shared';
import { MoneyTransferService } from './money-transfer.service';
import {
  MoneyTransferCreateSchema,
  MoneyTransferPostSchema,
  MoneyTransferPayoutSchema,
  MoneyTransferCancelSchema,
  MoneyTransferFeeRuleSchema,
  MoneyTransferCalculateFeeSchema,
} from './money-transfer.schema';

@Controller('money-transfer')
@UseGuards(JwtAuthGuard, PermissionGuard, BranchAccessGuard)
export class MoneyTransferController {
  constructor(private readonly svc: MoneyTransferService) {}

  @Post()
  @RequirePermission('transfer.create')
  create(
    @Body(new ZodValidationPipe(MoneyTransferCreateSchema)) input: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.create(input as never, user.id);
  }

  @Post(':id/post')
  @RequirePermission('transfer.create')
  post(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(MoneyTransferPostSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    void body;
    return this.svc.post(id, user.id);
  }

  @Post(':id/pay-out')
  @RequirePermission('transfer.payout')
  payOut(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(MoneyTransferPayoutSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.payout(id, user.id, body?.pickupCode, user.branchIds);
  }

  @Post(':id/cancel')
  @RequirePermission('transfer.cancel')
  cancel(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(MoneyTransferCancelSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.cancel(id, user.id, body.cancellationReason ?? body.reason);
  }

  @Get()
  @RequirePermission('transfer.view')
  list(
    @Query('branchId') branchId?: string,
    @Query('status') status?: string,
    @Query('channel') channel?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
    @Query('skip') skip?: string,
    @Query('take') take?: string,
  ) {
    return this.svc.list({
      branchId,
      status,
      channel,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      q,
      skip: skip ? Number(skip) : undefined,
      take: take ? Number(take) : undefined,
    });
  }

  @Get('fee-rules/list')
  @RequirePermission('transfer.manage')
  listFeeRules(@Query('branchId') branchId?: string) {
    return this.svc.listFeeRules(branchId);
  }

  @Post('fee-rules')
  @RequirePermission('transfer.manage')
  createFeeRule(
    @Body(new ZodValidationPipe(MoneyTransferFeeRuleSchema)) input: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.createFeeRule(input as never, user.id);
  }

  @Post('calculate')
  @RequirePermission('transfer.view')
  calculate(
    @Body(new ZodValidationPipe(MoneyTransferCalculateFeeSchema)) input: any,
    @Query('branchId') branchId?: string,
  ) {
    if (!branchId) {
      return {
        feeFixed: 0,
        feePercent: 0,
        feeTotal: 0,
        message: 'branchId verilmedi; kural eşleşmedi, 0 döndü',
      };
    }
    return this.svc.calculateFeeFor(branchId, input as never);
  }

  @Get(':id')
  @RequirePermission('transfer.view')
  getById(@Param('id') id: string) {
    return this.svc.getById(id);
  }
}