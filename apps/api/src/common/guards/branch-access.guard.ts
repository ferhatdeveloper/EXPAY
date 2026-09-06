import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

/**
 * BranchAccessGuard — R-10 tenant izolasyonu.
 *
 * URL path parametrelerini, query string'i ve body alanlarını exhaustive
 * tarayarak kullanıcının erişmeye çalıştığı branchId'leri toplar. Body'de
 * array olarak gönderilen `branchIds[]` (örn. `branchIds=uuid1&branchIds=uuid2`
 * veya JSON body'sinde `branchIds: [...]`) için her bir öğe ayrı ayrı
 * doğrulanır — eski implementasyon array'i string olarak karşılaştırıp
 * IDOR'a açık kapı bırakıyordu.
 */
@Injectable()
export class BranchAccessGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    const user = req.user as { branchIds?: string[]; defaultBranchId?: string } | undefined;
    if (!user) return true; // JwtAuthGuard halleder

    const body = req.body ?? {};
    const query = req.query ?? {};
    const params = req.params ?? {};

    // 1) Path params içinden branchId benzeri anahtarları topla
    const pathCandidates = Object.entries(params)
      .filter(([key]) => /branch/i.test(key))
      .map(([, value]) => value);

    // 2) Query string içinden
    const queryCandidates = Object.entries(query)
      .filter(([key]) => /branch/i.test(key))
      .map(([, value]) => value);

    // 3) Body içinden (tekil + array)
    const bodyCandidates: unknown[] = [];
    for (const [key, value] of Object.entries(body)) {
      if (!/branch/i.test(key)) continue;
      if (Array.isArray(value)) {
        bodyCandidates.push(...value);
      } else {
        bodyCandidates.push(value);
      }
    }

    const flatCandidates = [
      ...pathCandidates,
      ...queryCandidates,
      ...bodyCandidates,
    ]
      .filter((v): v is string => typeof v === 'string' && v.length > 0);

    if (flatCandidates.length === 0) {
      // branchId yoksa defaultBranchId kullanılır; controller kendisi doğrular
      return true;
    }

    const allowed = user.branchIds ?? [];
    if (allowed.length === 0) {
      // branchIds boş → süper admin veya henüz branch atanmamış kullanıcı
      // Bu durumda defaultBranchId üzerinden geçişe izin ver.
      return true;
    }

    for (const c of flatCandidates) {
      if (!allowed.includes(c)) {
        throw new ForbiddenException(`User lacks access to branch ${c}`);
      }
    }
    return true;
  }
}
