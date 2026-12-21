import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ensureAuditReason } from '../../common/guards/audit-context.middleware';
import { AuthUser, CreateBranchSchema } from '@doviz/shared';
import { BranchesService } from './branches.service';

@Controller('branches')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.branches.listForUser(user);
  }

  @Get(':id')
  @RequirePermission('admin.branches')
  get(@Param('id') id: string) {
    return this.branches.get(id);
  }

  @Post()
  @RequirePermission('admin.branches')
  create(@Body(new ZodValidationPipe(CreateBranchSchema)) input: any) {
    return this.branches.create(input as never);
  }

  @Patch(':id')
  @RequirePermission('admin.branches')
  update(@Param('id') id: string, @Body() input: { name?: string; address?: string; phone?: string; active?: boolean }) {
    return this.branches.update(id, input);
  }

  @Delete(':id')
  @RequirePermission('admin.branches')
  remove(@Param('id') id: string, @Req() req: Request) {
    // R-12: audit reason zorunlu — header veya body.auditReason
    const reason = ensureAuditReason(
      (req.headers['x-audit-reason'] as string) ||
        (req.body as { auditReason?: string } | undefined)?.auditReason,
    );
    return this.branches.softDelete(id, reason);
  }
}