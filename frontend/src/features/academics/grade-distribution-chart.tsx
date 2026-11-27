import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { GradeBand } from '@/types/api';
import { axisProps, chartColors, tooltipStyle } from '@/utils/chart-theme';

const BAND_COLORS = [chartColors.success, chartColors.primary, chartColors.sky, chartColors.warning, chartColors.destructive];

/** Bar chart of results per grade band (A → F), coloured from best to worst. */
export function GradeDistributionChart({ distribution }: { distribution: GradeBand[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={distribution} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={chartColors.grid} strokeDasharray="3 3" />
        <XAxis dataKey="label" {...axisProps} tickFormatter={(label: string) => label.split(' ')[0]} />
        <YAxis {...axisProps} allowDecimals={false} />
        <Tooltip {...tooltipStyle} formatter={(value: number) => [value, 'Results']} />
        <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={48}>
          {distribution.map((band, index) => (
            <Cell key={band.label} fill={BAND_COLORS[index % BAND_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
