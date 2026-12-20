import { ResponsiveContainer, AreaChart, Area } from 'recharts';
import { useMemo } from 'react';

export function Sparkline({
  data,
  color = '#3b82f6',
  height = 40,
}: {
  data: { value: number }[];
  color?: string;
  height?: number;
}) {
  const id = useMemo(
    () => `spark-${Math.random().toString(36).slice(2)}`,
    [],
  );
  return (
    <div style={{ height, width: '100%' }}>
      <ResponsiveContainer>
        <AreaChart data={data}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.4} />
              <stop offset="95%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={1.5}
            fill={`url(#${id})`}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}