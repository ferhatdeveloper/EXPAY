import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { ArbitrageController } from './arbitrage.controller';
import { ArbitrageService } from './arbitrage.service';

@Module({
  imports: [PrismaModule, ComplianceModule],
  controllers: [ArbitrageController],
  providers: [ArbitrageService],
})
export class ArbitrageModule {}
