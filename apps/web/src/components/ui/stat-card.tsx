import { cn } from '@/lib/cn';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { Card, CardContent } from './card';
import type { ReactNode } from 'react';

type Tone = 'blue' | 'green' | 'purple' | 'orange' | 'red' | 'gray';
type LegacyTone = 'emerald' | 'violet' | 'amber' | 'rose' | 'slate';
type StatTone = Tone | LegacyTone;

const toneAliases: Record<LegacyTone, Tone> = {
  emerald: 'green',
  violet: 'purple',
  amber: 'orange',
  rose: 'red',
  slate: 'gray',
};

const toneStyles: Record<Tone, { iconBg: string; iconColor: string; barGradient: string }> = {
  blue:   { iconBg: 'bg-blue-100 dark:bg-blue-900/40',   iconColor: 'text-blue-600 dark:text-blue-400',   barGradient: 'from-blue-500 to-blue-400' },
  green:  { iconBg: 'bg-green-100 dark:bg-green-900/40', iconColor: 'text-green-600 dark:text-green-400', barGradient: 'from-green-500 to-green-400' },
  purple: { iconBg: 'bg-purple-100 dark:bg-purple-900/40', iconColor: 'text-purple-600 dark:text-purple-400', barGradient: 'from-purple-500 to-purple-400' },
  orange: { iconBg: 'bg-orange-100 dark:bg-orange-900/40', iconColor: 'text-orange-600 dark:text-orange-400', barGradient: 'from-orange-500 to-orange-400' },
  red:    { iconBg: 'bg-red-100 dark:bg-red-900/40',     iconColor: 'text-red-600 dark:text-red-400',     barGradient: 'from-red-500 to-red-400' },
  gray:   { iconBg: 'bg-gray-100 dark:bg-gray-800',      iconColor: 'text-gray-600 dark:text-gray-400',   barGradient: 'from-gray-500 to-gray-400' },
};

export function StatCard({
  title, value, icon, trend, tone = 'blue', sublabel, progress,
}: {
  title: string;
  value: string;
  icon: ReactNode;
  trend?: { value: string; direction: 'up' | 'down' };
  tone?: StatTone;
  sublabel?: string;
  progress?: number;
}) {
  const t = toneStyles[toneAliases[tone as LegacyTone] ?? (tone as Tone)];
  return (
    <Card className="border border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <CardContent className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', t.iconBg, t.iconColor)}>
            {icon}
          </div>
          {trend && (
            <div className={cn('flex items-center gap-1 text-xs font-semibold', trend.direction === 'up' ? 'text-green-600' : 'text-red-600')}>
              {trend.direction === 'up' ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              {trend.value}
            </div>
          )}
        </div>
        <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">{value}</div>
        <div className="text-sm text-gray-600 dark:text-slate-400">{title}</div>
        {sublabel && <div className="mt-1 text-xs text-gray-500">{sublabel}</div>}
        {progress !== undefined && (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-slate-800">
            <div
              className={cn('h-full bg-gradient-to-r', t.barGradient)}
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
