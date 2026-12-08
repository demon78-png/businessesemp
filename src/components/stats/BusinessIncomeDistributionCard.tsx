import { useState } from 'react';
import { BarChart2, Building2, PieChart as PieChartIcon } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  Rectangle,
  ResponsiveContainer,
  Sector,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
  type PieSectorShapeProps,
} from 'recharts';
import type { BusinessIncomeDistributionEntry, BusinessIncomeDistributionSummary } from '../../game/analytics';
import { formatRate } from '../../game/formulas';
import { EmptyState, SectionCard } from '../ui';

type ChartViewMode = 'donut' | 'bar';

interface BusinessIncomeDistributionCardProps {
  distribution: BusinessIncomeDistributionSummary;
}

interface CustomTooltipPayloadItem {
  payload?: BusinessIncomeDistributionEntry;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: readonly CustomTooltipPayloadItem[];
}

function BusinessDistributionTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0]?.payload;
  if (!entry) return null;

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[#080F20]/95 px-3 py-2 shadow-xl text-xs space-y-1 max-w-[230px]">
      <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
        <span
          className="w-2.5 h-2.5 rounded-sm shrink-0"
          style={{ backgroundColor: entry.color }}
          aria-hidden="true"
        />
        <span className="truncate">{entry.name}</span>
      </div>
      <div className="text-[11px] text-[var(--text-secondary)]">
        {entry.industryName} · {entry.owned.toLocaleString()} units
      </div>
      <div className="flex items-center justify-between gap-4 pt-0.5 font-mono-num">
        <span className="text-[var(--status-positive)] font-semibold">
          {formatRate(entry.incomePerSec)}
        </span>
        <span className="text-[var(--accent-blue)] font-semibold">
          {entry.sharePct.toFixed(1)}%
        </span>
      </div>
    </div>
  );
}

function ColoredBarShape(props: BarShapeProps) {
  const payload = props.payload as BusinessIncomeDistributionEntry | undefined;
  const barFill = payload?.color ?? props.fill ?? '#19C995';
  return (
    <Rectangle
      x={props.x}
      y={props.y}
      width={props.width}
      height={props.height}
      radius={props.radius}
      fill={barFill}
    />
  );
}

function ColoredPieShape(props: PieSectorShapeProps) {
  const payload = props.payload as BusinessIncomeDistributionEntry | undefined;
  const sectorFill = payload?.color ?? props.fill ?? '#19C995';
  return (
    <Sector
      cx={props.cx}
      cy={props.cy}
      innerRadius={props.innerRadius}
      outerRadius={props.outerRadius}
      startAngle={props.startAngle}
      endAngle={props.endAngle}
      cornerRadius={props.cornerRadius}
      fill={sectorFill}
      stroke="#080F20"
      strokeWidth={2}
    />
  );
}

export function BusinessIncomeDistributionCard({
  distribution,
}: BusinessIncomeDistributionCardProps) {
  const [chartMode, setChartMode] = useState<ChartViewMode>('donut');

  const { entries, donutEntries, totalIncomePerSec, ownedBusinessCount, totalUnits } =
    distribution;
  const positiveBarEntries = entries.map((e) => ({
    ...e,
    chartIncome: Math.max(0, e.incomePerSec),
  }));
  const barChartHeight = Math.max(250, Math.min(900, entries.length * 36 + 24));

  return (
    <SectionCard
      testId="analytics-business-distribution"
      title="Owned Business Income Distribution"
      description="Interactive breakdown of operating profit share across all owned businesses"
      action={
        entries.length > 0 ? (
          <div
            role="group"
            aria-label="Chart visualization mode"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)]"
          >
            <button
              type="button"
              onClick={() => setChartMode('donut')}
              aria-pressed={chartMode === 'donut'}
              data-testid="biz-dist-mode-donut"
              className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                chartMode === 'donut'
                  ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <PieChartIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Share Donut</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('bar')}
              aria-pressed={chartMode === 'bar'}
              data-testid="biz-dist-mode-bar"
              className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                chartMode === 'bar'
                  ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>All Bars</span>
            </button>
          </div>
        ) : undefined
      }
    >
      {entries.length === 0 ? (
        <div data-testid="business-distribution-empty">
          <EmptyState
            icon={<Building2 className="w-5 h-5" />}
            title="No Owned Businesses Yet"
            description="Acquire businesses on the Businesses tab to visualize their live income distribution here."
          />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Quiet unboxed summary strip */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
            <span>
              <strong className="font-mono-num text-[var(--text-primary)]">
                {ownedBusinessCount}
              </strong>{' '}
              {ownedBusinessCount === 1 ? 'owned business' : 'owned businesses'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-mono-num text-[var(--text-primary)]">
                {totalUnits.toLocaleString()}
              </strong>{' '}
              total units
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Total operating flow:{' '}
              <strong className="font-mono-num text-[var(--status-positive)]">
                {formatRate(totalIncomePerSec)}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Recharts Visualization Panel */}
            <div className="lg:col-span-7 min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)]/70 p-3 sm:p-4">
              {chartMode === 'donut' ? (
                donutEntries.length === 0 ? (
                  <div className="h-[290px] flex items-center justify-center text-xs text-[var(--text-secondary)] text-center px-4">
                    Active owned businesses are currently generating $0.00/s. Resume operations to view revenue share.
                  </div>
                ) : (
                  <div className="relative h-[290px] w-full min-w-0">
                    <ResponsiveContainer width="100%" height={290} minWidth={0}>
                      <PieChart>
                        <Pie
                          data={donutEntries}
                          dataKey="incomePerSec"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={70}
                          outerRadius={112}
                          minAngle={donutEntries.length > 1 ? 3 : 0}
                          paddingAngle={donutEntries.length > 1 ? 2 : 0}
                          shape={ColoredPieShape}
                          isAnimationActive={false}
                        />
                        <Tooltip content={<BusinessDistributionTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                        {ownedBusinessCount} {ownedBusinessCount === 1 ? 'Business' : 'Businesses'}
                      </span>
                      <span className="font-mono-num text-sm sm:text-base font-bold text-[var(--text-primary)] mt-0.5">
                        {formatRate(totalIncomePerSec)}
                      </span>
                    </div>
                  </div>
                )
              ) : (
                <div className="max-h-[340px] overflow-y-auto pr-1 min-w-0">
                  <ResponsiveContainer width="100%" height={barChartHeight} minWidth={0}>
                    <BarChart
                      data={positiveBarEntries}
                      layout="vertical"
                      margin={{ top: 6, right: 18, left: 4, bottom: 6 }}
                    >
                      <CartesianGrid strokeDasharray="3 4" stroke="#26374D" horizontal={false} />
                      <XAxis
                        type="number"
                        tickFormatter={(val) => formatRate(Number(val))}
                        stroke="#9AAAC0"
                        tick={{ fill: '#9AAAC0', fontSize: 11 }}
                        axisLine={{ stroke: '#26374D' }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="shortName"
                        width={128}
                        stroke="#9AAAC0"
                        tick={{ fill: '#F4F7FC', fontSize: 11 }}
                        axisLine={{ stroke: '#26374D' }}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(56, 169, 244, 0.08)' }}
                        content={<BusinessDistributionTooltip />}
                      />
                      <Bar
                        dataKey="chartIncome"
                        radius={[0, 6, 6, 0]}
                        maxBarSize={22}
                        shape={ColoredBarShape}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Complete Breakdown Across All Owned Businesses */}
            <div className="lg:col-span-5 min-w-0">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] pb-2 mb-2 border-b border-[var(--border-subtle)]">
                <span className="font-medium text-[var(--text-primary)]">
                  All Owned Businesses ({ownedBusinessCount})
                </span>
                <span className="font-mono-num">Income · Share</span>
              </div>
              <ul
                data-testid="biz-dist-legend"
                className="max-h-[296px] overflow-y-auto pr-1 space-y-2.5"
              >
                {entries.map((entry, idx) => (
                  <li
                    key={entry.businessId}
                    data-testid={`biz-dist-row-${entry.businessId}`}
                    className="space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: entry.color }}
                          aria-hidden="true"
                        />
                        <span className="text-[var(--text-primary)] font-medium truncate">
                          {idx + 1}. {entry.name}
                        </span>
                      </div>
                      <span
                        className={`font-mono-num shrink-0 font-semibold ${
                          entry.incomePerSec < 0
                            ? 'text-[var(--status-negative)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {formatRate(entry.incomePerSec)} · {entry.sharePct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-secondary)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(entry.incomePerSec > 0 ? 2 : 0, entry.sharePct))}%`,
                            backgroundColor: entry.color,
                          }}
                        />
                      </div>
                      <span className="text-[11px] text-[var(--text-secondary)] shrink-0 font-mono-num">
                        {entry.owned}×{entry.isShutdown ? ' · Paused' : ''}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
