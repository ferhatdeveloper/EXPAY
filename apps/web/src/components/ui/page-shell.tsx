import * as React from 'react';
import { cn } from '@/lib/cn';

export function PageShell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('space-y-4 sm:space-y-6', className)}>{children}</div>;
}