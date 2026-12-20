import { Module } from '@nestjs/common';
import { ExchangeRatesService } from './exchange-rates.service';
import { ExchangeRatesController } from './exchange-rates.controller';
import { PublicExchangeRatesController } from './public-exchange-rates.controller';
import { RateDifferenceService } from './rate-difference.service';
import { RateFeedService } from './rate-feed.service';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [ExchangeRatesController, PublicExchangeRatesController],
  providers: [ExchangeRatesService, RateDifferenceService, RateFeedService],
  exports: [ExchangeRatesService, RateDifferenceService, RateFeedService],
})
export class ExchangeRatesModule {}
