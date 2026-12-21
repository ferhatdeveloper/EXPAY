import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { BranchAccessGuard } from '../../common/guards/branch-access.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUser } from '@doviz/shared';
import { GoldCounterService } from './gold-counter.service';
import { GoldPurchaseService } from './gold-purchase.service';

@Controller('gold-counter')
@UseGuards(JwtAuthGuard, PermissionGuard, BranchAccessGuard)
export class GoldCounterController {
  constructor(
    private readonly service: GoldCounterService,
    private readonly purchases: GoldPurchaseService,
  ) {}

  @Get('purchases')
  @RequirePermission('vezne.list')
  listPurchases(@Query('branchId') branchId: string) {
    return this.purchases.list(branchId);
  }

  @Post('purchases')
  @RequirePermission('vezne.receipt.create')
  createPurchase(
    @Body()
    body: {
      branchId: string;
      customerId: string;
      currencyCode?: string;
      paidAmount?: number;
      note?: string;
      lines: Array<{
        productId?: string;
        newProduct?: {
          name: string;
          productKind?: string;
          metalCode: string;
          purity?: number;
          piece?: boolean;
          unitGrams?: number;
          imageUrl?: string;
          barcode?: string;
          modelCode?: string;
          laborAmount?: number;
        };
        quantity?: number;
        grams?: number;
        unitCost: number;
      }>;
    },
    @CurrentUser() user: AuthUser,
  ) {
    return this.purchases.create(body, user);
  }

  @Post('purchases/:id/pay')
  @RequirePermission('vezne.receipt.create')
  payPurchase(
    @Param('id') id: string,
    @Body() body: { branchId: string; amount: number },
    @CurrentUser() user: AuthUser,
  ) {
    return this.purchases.pay(id, body, user);
  }

  @Get()
  @RequirePermission('vezne.list')
  list(@Query('branchId') branchId: string) {
    return this.service.list(branchId);
  }

  @Get('quote')
  @RequirePermission('vezne.receipt.create')
  quote(@Query('branchId') branchId: string, @Query('metalCode') metalCode: string) {
    return this.service.quote(branchId, metalCode || 'XAU');
  }

  @Get('stock')
  @RequirePermission('vezne.list')
  stock(@Query('branchId') branchId: string) {
    return this.service.stock(branchId);
  }

  @Get('products')
  @RequirePermission('vezne.list')
  listProducts(@Query('branchId') branchId: string) {
    return this.service.listProducts(branchId);
  }

  @Post('products/image')
  @RequirePermission('vezne.receipt.create')
  uploadProductImage(@Body() body: { mimeType?: string; dataBase64?: string }) {
    return this.service.uploadProductImage(body);
  }

  @Post('products')
  @RequirePermission('vezne.receipt.create')
  createProduct(
    @Body()
    body: {
      branchId: string;
      name: string;
      productKind?: string;
      metalCode: string;
      purity?: number;
      piece?: boolean;
      unitGrams?: number;
      imageUrl?: string;
      barcode?: string;
      modelCode?: string;
      laborAmount?: number;
    },
  ) {
    return this.service.createProduct(body);
  }

  @Post('products/:id/stock-in')
  @RequirePermission('vezne.receipt.create')
  stockInProduct(
    @Param('id') id: string,
    @Body() body: { branchId: string; quantity?: number; grams?: number },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.stockInProduct(id, body, user);
  }

  @Post('products/:id/stock-adjust')
  @RequirePermission('vezne.receipt.create')
  stockAdjustProduct(
    @Param('id') id: string,
    @Body() body: { branchId: string; quantity?: number; grams?: number; note?: string },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.stockAdjustProduct(id, body, user);
  }

  @Post('ensure-till')
  @RequirePermission('vezne.receipt.create')
  ensureTill(@Body() body: { branchId: string; metalCode: string }) {
    return this.service.ensureTill(body.branchId, body.metalCode);
  }

  @Post()
  @RequirePermission('vezne.receipt.create')
  create(
    @Body()
    body: {
      branchId: string;
      dealType: 'BUY' | 'SELL';
      dealKind?: string;
      productKind?: string;
      metalCode: string;
      quantity?: number;
      grams?: number;
      purity?: number;
      ratePerGram?: number;
      fireGrams?: number;
      firePercent?: number;
      laborIqd?: number;
      laborMode?: string;
      customerId?: string;
      customerName?: string;
      idType?: string;
      idNumber?: string;
      description?: string;
      catalogProductId?: string;
    },
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.create(body, user);
  }

  @Post(':id/void')
  @RequirePermission('vezne.receipt.create')
  voidDeal(
    @Param('id') id: string,
    @Body() body: { branchId: string },
    @Query('branchId') queryBranchId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.voidDeal(id, body.branchId || queryBranchId, user);
  }
}
