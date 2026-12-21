import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { IncomingRemittanceController } from './incoming-remittance.controller';
import { IncomingRemittanceService } from './incoming-remittance.service';

@Module({
  imports: [PrismaModule, ComplianceModule],
  controllers: [IncomingRemittanceController],
  providers: [IncomingRemittanceService],
})
export class IncomingRemittanceModule {}
