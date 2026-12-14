import React, { memo, useId } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { motion } from 'motion/react';
import { ChartViewport, EASE_SMOOTH } from '../motion/MotionPrimitives';
import { formatStudyDuration, toPersianDigits } from '../../utils/persian';

const CHART_TOOLTIP_CONTENT_STYLE: React.CSSProperties = {
  borderRadius: '12px',
  backgroundColor: 'var(--bg-surface)',
  color: 'var(--ink-primary)',
  border: '1px solid var(--border-strong)',
  boxShadow: '0 10px 24px -6px rgba(15, 23, 42, 0.18)',
  fontFamily: 'Vazirmatn',
  fontSize: '12px',
  direction: 'rtl',
};

const CHART_TOOLTIP_LABEL_STYLE: React.CSSProperties = {
  color: 'var(--accent-ink)',
  fontWeight: 800,
  marginBottom: '2px',
};

const CHART_TOOLTIP_ITEM_STYLE: React.CSSProperties = {
  color: 'var(--ink-primary)',
  fontWeight: 700,
};

interface CustomBarShapeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
  index?: number;
  radius?: [number, number, number, number];
}

function buildRoundedBarPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: [number, number, number, number]
): string {
  if (height <= 0.5 || width <= 0.5) return '';
  const [tl, tr, br, bl] = radius;
  const rTL = Math.min(tl, width / 2, height / 2);
  const rTR = Math.min(tr, width / 2, height / 2);
  const rBR = Math.min(br, width / 2, height / 2);
  const rBL = Math.min(bl, width / 2, height / 2);

  return [
    `M ${x + rTL} ${y}`,
    `L ${x + width - rTR} ${y}`,
    `Q ${x + width} ${y} ${x + width} ${y + rTR}`,
    `L ${x + width} ${y + height - rBR}`,
    `Q ${x + width} ${y + height} ${x + width - rBR} ${y + height}`,
    `L ${x + rBL} ${y + height}`,
    `Q ${x} ${y + height} ${x} ${y + height - rBL}`,
    `L ${x} ${y + rTL}`,
    `Q ${x} ${y} ${x + rTL} ${y}`,
    'Z',
  ].join(' ');
}

// Animate the SVG path in CSS to avoid a React update per bar on every frame.
const StaggeredBarShape: React.FC<CustomBarShapeProps> = ({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  fill = 'var(--accent)',
  index = 0,
  radius = [9, 9, 4, 4],
}) => {
  if (![x,y,height,width].every(Number.isFinite) || height <= 0 || width <= 0) return null;
  return <path d={buildRoundedBarPath(x,y,width,height,radius)} fill={fill} stroke="none"
    className="yar-bar-rise" style={{animationDelay:Math.min(index * 24, 150)+'ms'}} />;
};

// Stable top-level renderers so Recharts never remounts bar nodes on tooltip hover
const renderSingleBarShape = (props: unknown) => (
  <StaggeredBarShape {...(props as CustomBarShapeProps)} radius={[9, 9, 4, 4]} />
);

const renderGroupedBarShape = (props: unknown) => (
  <StaggeredBarShape {...(props as CustomBarShapeProps)} radius={[7, 7, 3, 3]} />
);

/* ---------------- 1. Single-Series Staggered Bar Chart ---------------- */
export interface StudyBarDatum {
  label: string;
  hours: number;
}

interface AnimatedStudyBarChartProps {
  data: StudyBarDatum[];
  heightClass?: string;
  showGrid?: boolean;
  showYAxis?: boolean;
  maxBarSize?: number;
  tooltipLabel?: string;
  animationKey: string;
}

export const AnimatedStudyBarChart = memo<AnimatedStudyBarChartProps>(
  ({
    data,
    heightClass = 'h-60',
    showGrid = true,
    showYAxis = true,
    maxBarSize = 34,
    tooltipLabel = 'مدت مطالعه',
    animationKey,
  }) => {
    const gradId = `yarBarGrad-${useId().replace(/:/g, '')}`;

    return (
      <ChartViewport className={`${heightClass} w-full`}>
        {(inView) => (
          <div className="w-full h-full tabular-nums" dir="ltr">
            {inView && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart aria-label="زمان مطالعه به ساعت"
                  key={animationKey}
                  data={data}
                  margin={{ top: 10, right: 10, left: showYAxis ? 0 : 8, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-accent-start)" />
                      <stop offset="100%" stopColor="var(--chart-accent-end)" />
                    </linearGradient>
                  </defs>
                  {showGrid && (
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(116,122,145,0.16)"
                      vertical={false}
                    />
                  )}
                  <XAxis
                    reversed
                    dataKey="label"
                    interval={data.length <= 7 ? 0 : 'preserveStartEnd'}
                    padding={{ left: 8, right: 8 }}
                    tickMargin={6}
                    tick={{ fill: 'var(--ink-muted)', fontSize: 12, fontFamily: 'Vazirmatn' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  {showYAxis && (
                    <YAxis
                      width={28}
                      tick={{ fill: 'var(--ink-muted)', fontSize: 12, fontFamily: 'Vazirmatn' }}
                      tickFormatter={(v) => toPersianDigits(v)}
                      axisLine={false}
                      tickLine={false}
                    />
                  )}
                  <Tooltip position={{ y: 4 }} isAnimationActive={false}
                    cursor={{ fill: 'var(--accent-soft)', fillOpacity: 0.45, radius: 8, stroke: 'transparent', strokeWidth: 0 }}
                    contentStyle={CHART_TOOLTIP_CONTENT_STYLE}
                    labelStyle={CHART_TOOLTIP_LABEL_STYLE}
                    itemStyle={CHART_TOOLTIP_ITEM_STYLE}
                    formatter={(v) => [`${toPersianDigits(Number(v ?? 0))} ساعت`, tooltipLabel]}
                  />
                  <Bar
                    dataKey="hours"
                    label={{position:'top',fontSize:10,fill:'var(--ink-secondary)',formatter:(v:unknown)=>toPersianDigits(Number(v))}}
                    fill={`url(#${gradId})`}
                    maxBarSize={maxBarSize}
                    isAnimationActive={false}
                    shape={renderSingleBarShape}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        )}
      </ChartViewport>
    );
  }
);
AnimatedStudyBarChart.displayName = 'AnimatedStudyBarChart';

/* ---------------- 2. Grouped Dual Comparison Bar Chart ---------------- */
export interface ComparisonBarDatum {
  label: string;
  me: number;
  partner: number;
}

interface AnimatedComparisonBarChartProps {
  data: ComparisonBarDatum[];
  myLabel: string;
  partnerLabel: string;
  animationKey: string;
}

export const AnimatedComparisonBarChart = memo<AnimatedComparisonBarChartProps>(
  ({ data, myLabel, partnerLabel, animationKey }) => {
    const uid = useId().replace(/:/g, '');
    const meGradId = `yarCmpMe-${uid}`;
    const partnerGradId = `yarCmpPartner-${uid}`;

    return (
      <ChartViewport className="h-56 w-full">
        {(inView) => (
          <div className="w-full h-full tabular-nums" dir="ltr">
            {inView && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart aria-label="مقایسهٔ زمان مطالعه"
                  key={animationKey}
                  data={data}
                  margin={{ top: 8, right: 10, left: 0, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id={meGradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-accent-start)" />
                      <stop offset="100%" stopColor="var(--chart-accent-end)" />
                    </linearGradient>
                    <linearGradient id={partnerGradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#9D98FF" />
                      <stop offset="100%" stopColor="#7771EB" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(116,122,145,0.16)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    interval={data.length <= 7 ? 0 : 'preserveStartEnd'}
                    padding={{ left: 8, right: 8 }}
                    tickMargin={6}
                    tick={{ fill: 'var(--ink-muted)', fontSize: 12, fontFamily: 'Vazirmatn' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    width={28}
                    tick={{ fill: 'var(--ink-muted)', fontSize: 12, fontFamily: 'Vazirmatn' }}
                    tickFormatter={(v) => toPersianDigits(v)}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip position={{ y: 4 }} isAnimationActive={false}
                    cursor={{ fill: 'var(--accent-soft)', fillOpacity: 0.45, radius: 8, stroke: 'transparent', strokeWidth: 0 }}
                    contentStyle={CHART_TOOLTIP_CONTENT_STYLE}
                    labelStyle={CHART_TOOLTIP_LABEL_STYLE}
                    itemStyle={CHART_TOOLTIP_ITEM_STYLE}
                    formatter={(v, name) => [
                      `${toPersianDigits(Number(v ?? 0))} ساعت`,
                      name === 'me' ? myLabel : partnerLabel,
                    ]}
                  />
                  <Bar
                    dataKey="me"
                    fill={`url(#${meGradId})`}
                    maxBarSize={18}
                    isAnimationActive={false}
                    shape={renderGroupedBarShape}
                  />
                  <Bar
                    dataKey="partner"
                    fill={`url(#${partnerGradId})`}
                    maxBarSize={18}
                    isAnimationActive={false}
                    shape={renderGroupedBarShape}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        )}
      </ChartViewport>
    );
  }
);
AnimatedComparisonBarChart.displayName = 'AnimatedComparisonBarChart';

/* ---------------- 3. Progressive Draw Area / Line Chart ---------------- */
export interface AreaTrendDatum {
  label: string;
  value: number;
}

interface AnimatedAreaTrendChartProps {
  data: AreaTrendDatum[];
  gradientId: string;
  strokeColor: string;
  unitSuffix: string;
  tooltipSeriesLabel: string;
  heightClass?: string;
  yDomain?: [number, number] | ['auto', 'auto'];
  animationKey: string;
}

export const AnimatedAreaTrendChart = memo<AnimatedAreaTrendChartProps>(
  ({
    data,
    gradientId,
    strokeColor,
    unitSuffix,
    tooltipSeriesLabel,
    heightClass = 'h-60',
    yDomain = ['auto', 'auto'],
    animationKey,
  }) => {
    return (
      <ChartViewport className={`${heightClass} w-full`}>
        {(inView) => (
          <div className="w-full h-full tabular-nums" dir="ltr">
            {inView && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart aria-label={tooltipSeriesLabel}
                  key={animationKey}
                  data={data}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={strokeColor} stopOpacity={0.32} />
                      <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(116,122,145,0.16)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    interval="preserveStartEnd"
                    padding={{ left: 8, right: 8 }}
                    tickMargin={6}
                    tick={{ fill: 'var(--ink-muted)', fontSize: 12, fontFamily: 'Vazirmatn' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    width={30}
                    domain={yDomain}
                    tick={{ fill: 'var(--ink-muted)', fontSize: 12, fontFamily: 'Vazirmatn' }}
                    tickFormatter={(v) => toPersianDigits(v)}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip position={{ y: 4 }} isAnimationActive={false} cursor={{stroke:"var(--accent-ink)",strokeWidth:1,strokeDasharray:"3 4"}}
                    contentStyle={CHART_TOOLTIP_CONTENT_STYLE}
                    labelStyle={CHART_TOOLTIP_LABEL_STYLE}
                    itemStyle={CHART_TOOLTIP_ITEM_STYLE}
                    formatter={(v) => [
                      `${toPersianDigits(Number(v ?? 0))}${unitSuffix}`,
                      tooltipSeriesLabel,
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={strokeColor}
                    strokeWidth={2.5}
                    fill={`url(#${gradientId})`}
                    dot={{ r: 3.5, fill: strokeColor, strokeWidth: 2, stroke: 'var(--bg-surface)' }}
                    activeDot={{ r: 5.5, fill: strokeColor, strokeWidth: 2, stroke: 'var(--bg-surface)' }}
                    isAnimationActive={!window.matchMedia('(prefers-reduced-motion: reduce)').matches}
                    animationBegin={60}
                    animationDuration={320}
                    animationEasing="ease-out"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        )}
      </ChartViewport>
    );
  }
);
AnimatedAreaTrendChart.displayName = 'AnimatedAreaTrendChart';

/* ---------------- 4. Smooth Radial Donut / Pie Chart ---------------- */
export interface DonutDatum {
  id: string;
  name: string;
  color: string;
  minutes: number;
}

interface AnimatedDonutChartProps {
  data: DonutDatum[];
  animationKey: string;
}

export const AnimatedDonutChart = memo<AnimatedDonutChartProps>(({ data, animationKey }) => {
  return (
    <ChartViewport className="h-44 w-full">
      {(inView) => (
        <motion.div
          className="w-full h-full"
          dir="ltr"
          initial={{ opacity: 0, scale: 0.84, rotate: -18 }}
          animate={
            inView
              ? { opacity: 1, scale: 1, rotate: 0 }
              : { opacity: 0, scale: 0.84, rotate: -18 }
          }
          transition={{ duration: 0.7, ease: EASE_SMOOTH }}
        >
          {inView && (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart aria-label="سهم درس‌ها از مطالعه" key={animationKey}>
                <Pie stroke="var(--bg-surface)" rootTabIndex={-1}
                  data={data}
                  dataKey="minutes"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={44}
                  outerRadius={68}
                  paddingAngle={3}
                  startAngle={90}
                  endAngle={-270}
                  isAnimationActive={!window.matchMedia('(prefers-reduced-motion: reduce)').matches}
                  animationBegin={60}
                  animationDuration={320}
                  animationEasing="ease-out"
                >
                  {data.map((entry) => (
                    <Cell key={entry.id} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip cursor={false}
                  contentStyle={CHART_TOOLTIP_CONTENT_STYLE}
                  labelStyle={CHART_TOOLTIP_LABEL_STYLE}
                  itemStyle={CHART_TOOLTIP_ITEM_STYLE}
                  formatter={(v) => [formatStudyDuration(Number(v ?? 0)), 'مطالعه']}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </motion.div>
      )}
    </ChartViewport>
  );
});
AnimatedDonutChart.displayName = 'AnimatedDonutChart';
