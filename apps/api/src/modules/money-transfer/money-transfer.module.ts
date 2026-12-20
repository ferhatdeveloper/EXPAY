import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { MoneyTransferController } from './money-transfer.controller';
import { MoneyTransferService } from './money-transfer.service';

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [MoneyTransferController],
  providers: [MoneyTransferService],
  exports: [MoneyTransferService],
})
export class MoneyTransferModule {}