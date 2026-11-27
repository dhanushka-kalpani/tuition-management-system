/** Colours and shared props for Recharts so charts match the theme in light and dark mode. */
export const chartColors = {
  primary: 'hsl(var(--chart-1))',
  accent: 'hsl(var(--chart-2))',
  warning: 'hsl(var(--chart-3))',
  pink: 'hsl(var(--chart-4))',
  sky: 'hsl(var(--chart-5))',
  grid: 'hsl(var(--border))',
  axis: 'hsl(var(--muted-foreground))',
  success: 'hsl(var(--success))',
  destructive: 'hsl(var(--destructive))',
};

export const axisProps = {
  stroke: chartColors.axis,
  fontSize: 12,
  tickLine: false,
  axisLine: false,
} as const;

export const tooltipStyle = {
  contentStyle: {
    background: 'hsl(var(--popover))',
    border: '1px solid hsl(var(--border))',
    borderRadius: 8,
    color: 'hsl(var(--popover-foreground))',
    fontSize: 12,
  },
  labelStyle: { color: 'hsl(var(--muted-foreground))' },
  cursor: { fill: 'hsl(var(--muted))', opacity: 0.5 },
} as const;
