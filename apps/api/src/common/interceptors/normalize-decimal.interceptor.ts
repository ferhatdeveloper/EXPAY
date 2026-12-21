import { CallHandler, ExecutionContext, Injectable, NestInterceptor, StreamableFile } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { normalizeDecimals } from '../../prisma/prisma.service';

/**
 * Global response interceptor that converts Prisma Decimal / bigint values to
 * plain JS numbers so JSON serialization emits numbers instead of strings.
 * Without this, frontend code like `rate.toFixed(4)` throws because rate is
 * a string like "32.0000".
 */
@Injectable()
export class NormalizeDecimalInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((data) => (data instanceof StreamableFile ? data : normalizeDecimals(data))),
    );
  }
}
