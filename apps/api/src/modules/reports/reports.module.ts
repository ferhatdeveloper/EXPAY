import { Module } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { ReportsController } from './reports.controller';
import { ExchangeXmlService } from './exchange-xml.service';

@Module({
  controllers: [ReportsController],
  providers: [ReportsService, ExchangeXmlService],
  exports: [ReportsService],
})
export class ReportsModule {}