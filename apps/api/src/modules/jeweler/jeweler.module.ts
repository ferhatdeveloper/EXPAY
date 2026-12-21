import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { GoldCounterModule } from '../gold-counter/gold-counter.module';
import { JewelerController } from './jeweler.controller';
import { JewelerService } from './jeweler.service';

@Module({
  imports: [PrismaModule, GoldCounterModule],
  controllers: [JewelerController],
  providers: [JewelerService],
})
export class JewelerModule {}
