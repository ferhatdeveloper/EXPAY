import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { MoneyTransferController } from './money-transfer.controller';
import { MoneyTransferService } from './money-transfer.service';
import { ComplianceModule } from '../compliance/compliance.module';

@Module({
  imports: [PrismaModule, AuditModule, ComplianceModule],
  controllers: [MoneyTransferController],
  providers: [MoneyTransferService],
  exports: [MoneyTransferService],
})
export class MoneyTransferModule {}