import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { BranchAccessGuard } from '../../common/guards/branch-access.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUser } from '@doviz/shared';
import { JewelerService } from './jeweler.service';

@Controller('jeweler')
@UseGuards(JwtAuthGuard, PermissionGuard, BranchAccessGuard)
export class JewelerController {
  constructor(private readonly service: JewelerService) {}

  @Get('jobs')
  @RequirePermission('vezne.list')
  listJobs(@Query('branchId') branchId: string) {
    return this.service.listJobs(branchId);
  }

  @Post('jobs')
  @RequirePermission('vezne.receipt.create')
  createJob(
    @Body()
    body: {
      branchId: string;
      jobKind?: string;
      customerId?: string;
      catalogProductId?: string;
      craftsmanName?: string;
      productName: string;
      barcode?: string;
      metalCode?: string;
      purity?: number;
      gramsIn: number;
      laborAmount?: number;
      dueDate?: string;
      note?: string;
    },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createJob(body, user);
  }

  @Post('jobs/:id/status')
  @RequirePermission('vezne.receipt.create')
  updateJobStatus(
    @Param('id') id: string,
    @Body() body: { branchId: string; status: string; gramsOut?: number; laborAmount?: number; note?: string },
  ) {
    return this.service.updateJobStatus(id, body);
  }

  @Get('counts')
  @RequirePermission('vezne.list')
  listCounts(@Query('branchId') branchId: string) {
    return this.service.listCounts(branchId);
  }

  @Get('counts/:id')
  @RequirePermission('vezne.list')
  getCount(@Param('id') id: string, @Query('branchId') branchId: string) {
    return this.service.getCount(id, branchId);
  }

  @Post('counts')
  @RequirePermission('vezne.receipt.create')
  createCount(@Body() body: { branchId: string; note?: string }, @CurrentUser() user: AuthUser) {
    return this.service.createCount(body.branchId, user, body.note);
  }

  @Post('counts/:id/lines/:lineId')
  @RequirePermission('vezne.receipt.create')
  updateCountLine(
    @Param('id') id: string,
    @Param('lineId') lineId: string,
    @Body() body: { branchId: string; countedQty?: number; countedGrams?: number },
  ) {
    return this.service.updateCountLine(id, lineId, body);
  }

  @Post('counts/:id/post')
  @RequirePermission('vezne.receipt.create')
  postCount(@Param('id') id: string, @Body() body: { branchId: string }, @CurrentUser() user: AuthUser) {
    return this.service.postCount(id, body.branchId, user);
  }

  @Post('products/:id/card')
  @RequirePermission('vezne.receipt.create')
  updateProductCard(
    @Param('id') id: string,
    @Body() body: { branchId: string; barcode?: string; modelCode?: string; laborAmount?: number },
  ) {
    return this.service.updateProductCard(id, body);
  }

  @Get('reports')
  @RequirePermission('vezne.list')
  reports(
    @Query('branchId') branchId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.reports(branchId, from, to);
  }
}
