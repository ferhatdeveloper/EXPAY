import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { SettingsService } from './settings.service';
import { UpdateProjectSettingsSchema } from './settings.schema';

@Controller('settings')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class SettingsController {
  constructor(private readonly svc: SettingsService) {}

  @Get()
  @RequirePermission('admin.systemSettings')
  get() {
    return this.svc.get('default');
  }

  @Put()
  @RequirePermission('admin.systemSettings')
  update(
    @Body(new ZodValidationPipe(UpdateProjectSettingsSchema)) input: unknown,
  ) {
    return this.svc.update('default', input as never);
  }
}
