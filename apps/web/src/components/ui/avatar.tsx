import * as React from 'react';
import { cn } from '@/lib/cn';

export function Avatar({
  children,
  className,
  fallback,
}: {
  children?: React.ReactNode;
  className?: string;
  fallback?: string;
}) {
  return (
    <div
      className={cn(
        'flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-600 text-xs font-bold text-white shadow-sm',
        className,
      )}
    >
      {children ?? fallback?.slice(0, 2).toUpperCase()}
    </div>
  );
}