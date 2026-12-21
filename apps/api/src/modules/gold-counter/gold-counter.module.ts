import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { GoldCounterController } from './gold-counter.controller';
import { GoldProductImageController } from './gold-product-image.controller';
import { GoldCounterService } from './gold-counter.service';
import { GoldPurchaseService } from './gold-purchase.service';

@Module({
  imports: [PrismaModule, ComplianceModule],
  controllers: [GoldCounterController, GoldProductImageController],
  providers: [GoldCounterService, GoldPurchaseService],
  exports: [GoldCounterService],
})
export class GoldCounterModule {}
