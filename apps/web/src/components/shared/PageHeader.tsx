import { cn } from '@/lib/cn';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { PageInfoButton } from './PageInfoButton';

export function PageHeader({
  title, description, icon: Icon, actions, className,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3', className)}>
      <div className="flex items-start gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-gray-900 dark:text-slate-50 sm:text-2xl">
            {Icon && <Icon className="h-5 w-5 shrink-0 text-blue-600 sm:h-6 sm:w-6" />}
            <span className="min-w-0 break-words">{title}</span>
          </h1>
          {description && <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">{description}</p>}
        </div>
        <PageInfoButton variant="header" />
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
