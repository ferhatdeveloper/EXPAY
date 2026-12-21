import { Controller, Get, Header, Param, StreamableFile } from '@nestjs/common';
import { GoldCounterService } from './gold-counter.service';

@Controller('gold-counter/images')
export class GoldProductImageController {
  constructor(private readonly service: GoldCounterService) {}

  @Get(':file')
  @Header('Cache-Control', 'public, max-age=86400')
  getImage(@Param('file') file: string) {
    const image = this.service.openProductImage(file);
    return new StreamableFile(image.stream, { type: image.contentType });
  }
}
