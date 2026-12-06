import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CreditCard,
  Info,
  Landmark,
  Receipt,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { ALL_BUSINESSES } from '../game/catalog';
import {
  CORPORATE_TAX_RATE,
  INVESTMENT_INSTRUMENTS,
  LOAN_OFFERS,
  MAX_ACTIVE_LOANS,
  SMALL_BUSINESS_TAX_FREE_PROFIT_PER_SEC,
  getMacroPhaseConfig,
} from '../game/financeCatalog';
import {
  calculateBorrowingLimit,
  calculateBusinessAssetsValue,
  calculateGlobalExpansionSummary,
  calculateHRModifiers,
  calculateInvestmentPortfolioValue,
  calculateNetCashFlowPerSec,
  calculateNetWorth,
  calculatePlayerMaBonus,
  calculateResearchModifiers,
  calculateTotalAssets,
  calculateTotalGrossRevenuePerSec,
  calculateTotalLiabilities,
  calculateTotalOperatingCostPerSec,
  calculateTotalTaxPerSec,
  formatCurrency,
  formatDuration,
  formatRate,
  getBusinessFinancialReport,
} from '../game/formulas';
import type { FinancialSnapshot, GameState, TransactionCategory } from '../types/game';
import financeBannerImg from '../assets/images/finance_treasury_vault_1796554197679.jpg';

interface FinanceViewProps {
  state: GameState;
  onDeposit: (amount: number) => void;
  onWithdraw: (amount: number) => void;
  onTakeLoan: (offerId: string, principal: number) => void;
  onRepayLoan: (loanId: string, payFull: boolean) => void;
  onBuyInvestment: (instrumentId: string, units: number) => void;
  onSellInvestment: (instrumentId: string, units: number) => void;
}

type FinanceSubTab = 'overview' | 'banking' | 'investments' | 'ledger';
type TimeRange = '1m' | '5m' | '15m' | 'all';
type ChartMetric = 'netWorth' | 'netProfitPerSec';
type LedgerFilter =
  | 'all'
  | 'business'
  | 'global'
  | 'research'
  | 'banking'
  | 'loans'
  | 'investments'
  | 'hr'
  | 'taxes';

const SUB_TABS: readonly { id: FinanceSubTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'banking', label: 'Banking & Loans' },
  { id: 'investments', label: 'Investments' },
  { id: 'ledger', label: 'Ledger' },
];

const RANGE_SECONDS: Record<TimeRange, number | null> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  all: null,
};

function matchesLedgerFilter(category: TransactionCategory, filter: LedgerFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'business') {
    return (
      category === 'business_purchase' ||
      category === 'business_sale' ||
      category === 'business_upgrade' ||
      category === 'manager_hire' ||
      category === 'corporate_ma'
    );
  }
  if (filter === 'global') return category === 'global_expansion';
  if (filter === 'research') {
    return category === 'research' || category === 'progression_reward';
  }
  if (filter === 'banking') return category === 'bank_transfer';
  if (filter === 'loans') return category === 'loan';
  if (filter === 'investments') return category === 'investment' || category === 'dividend';
  if (filter === 'hr') return category === 'hr_payroll' || category === 'manager_hire';
  return (
    category === 'tax' ||
    category === 'prestige' ||
    category === 'offline_claim' ||
    category === 'multiplayer_syndicate'
  );
}

function formatCategoryLabel(category: TransactionCategory): string {
  switch (category) {
    case 'business_purchase':
      return 'Acquisition';
    case 'business_sale':
      return 'Liquidation';
    case 'business_upgrade':
      return 'Operations';
    case 'manager_hire':
      return 'Management';
    case 'global_expansion':
      return 'Global Expansion';
    case 'research':
      return 'Research & Dev';
    case 'progression_reward':
      return 'Rewards';
    case 'bank_transfer':
      return 'Treasury';
    case 'loan':
      return 'Credit';
    case 'investment':
      return 'Markets';
    case 'dividend':
      return 'Yield';
    case 'hr_payroll':
      return 'Payroll & HR';
    case 'tax':
      return 'Tax';
    case 'prestige':
      return 'Prestige';
    case 'offline_claim':
      return 'Offline';
    case 'multiplayer_syndicate':
      return 'Multiplayer';
    case 'corporate_ma':
      return 'Corporate M&A';
    default:
      return category;
  }
}

function formatTimeStamp(ts: number): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

interface FinancialSvgChartProps {
  snapshots: readonly FinancialSnapshot[];
  metric: ChartMetric;
}

function FinancialSvgChart({ snapshots, metric }: FinancialSvgChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 680;
  const height = 220;
  const padLeft = 78;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 28;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const series = useMemo(() => {
    if (snapshots.length === 0) return [];
    if (snapshots.length === 1) return [snapshots[0], snapshots[0]];
    return snapshots;
  }, [snapshots]);

  const values = series.map((s) => (metric === 'netWorth' ? s.netWorth : s.netProfitPerSec));
  const rawMin = Math.min(...values, 0);
  const rawMax = Math.max(...values, 1);
  const span = Math.max(1, rawMax - rawMin);
  const minVal = rawMin < 0 ? rawMin - span * 0.08 : 0;
  const maxVal = rawMax + span * 0.1;
  const effectiveSpan = Math.max(1e-6, maxVal - minVal);

  const coords = series.map((snap, idx) => {
    const x = padLeft + (series.length > 1 ? (idx / (series.length - 1)) * innerW : innerW / 2);
    const val = metric === 'netWorth' ? snap.netWorth : snap.netProfitPerSec;
    const y = padTop + innerH - ((val - minVal) / effectiveSpan) * innerH;
    return { x, y, val, snap };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';

  const activeIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < coords.length
      ? hoverIdx
      : coords.length - 1;
  const activePoint = coords[activeIdx];

  const yTicks = [0, 0.5, 1].map((t) => ({
    y: padTop + innerH - t * innerH,
    value: minVal + t * effectiveSpan,
  }));

  const strokeColor = metric === 'netWorth' ? '#EAB308' : '#10B981';

  return (
    <div className="space-y-2">
      {activePoint && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-3">
            <span className="font-mono-num text-white font-semibold">
              {metric === 'netWorth'
                ? formatCurrency(activePoint.val)
                : formatRate(activePoint.val)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatTimeStamp(activePoint.snap.timestamp)}</span>
          </div>
          <div className="flex items-center gap-3 font-mono-num">
            <span>Rev {formatRate(activePoint.snap.grossRevenuePerSec)}</span>
            <span aria-hidden="true">·</span>
            <span>Exp {formatRate(activePoint.snap.operatingCostPerSec)}</span>
            <span aria-hidden="true">·</span>
            <span>Tax {formatRate(activePoint.snap.taxPerSec)}</span>
          </div>
        </div>
      )}

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-48 sm:h-56 select-none"
          role="img"
          aria-label={
            metric === 'netWorth' ? 'Net worth history chart' : 'Net cash flow per second chart'
          }
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="financeAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={width - padRight}
                y2={tick.y}
                stroke="rgba(148, 163, 184, 0.14)"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                fill="#94A3B8"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {metric === 'netWorth' ? formatCurrency(tick.value) : formatRate(tick.value)}
              </text>
            </g>
          ))}

          {areaPath && <path d={areaPath} fill="url(#financeAreaGrad)" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {activePoint && (
            <>
              <line
                x1={activePoint.x}
                y1={padTop}
                x2={activePoint.x}
                y2={padTop + innerH}
                stroke="rgba(226, 232, 240, 0.2)"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="4.5"
                fill={strokeColor}
                stroke="#0F192D"
                strokeWidth="2"
              />
            </>
          )}

          {coords.map((pt, idx) => (
            <rect
              key={idx}
              x={pt.x - Math.max(4, innerW / Math.max(2, coords.length) / 2)}
              y={padTop}
              width={Math.max(8, innerW / Math.max(2, coords.length))}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
            />
          ))}

          {coords.length >= 2 && (
            <>
              <text
                x={padLeft}
                y={height - 6}
                fill="#64748B"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatTimeStamp(coords[0].snap.timestamp)}
              </text>
              <text
                x={width - padRight}
                y={height - 6}
                textAnchor="end"
                fill="#64748B"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatTimeStamp(coords[coords.length - 1].snap.timestamp)}
              </text>
            </>
          )}
        </svg>
      </div>
    </div>
  );
}

export function FinanceView({
  state,
  onDeposit,
  onWithdraw,
  onTakeLoan,
  onRepayLoan,
  onBuyInvestment,
  onSellInvestment,
}: FinanceViewProps) {
  const [subTab, setSubTab] = useState<FinanceSubTab>('overview');
  const [timeRange, setTimeRange] = useState<TimeRange>('all');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('netWorth');
  const [bankAmountInput, setBankAmountInput] = useState<string>('100');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');
  const [bannerImgError, setBannerImgError] = useState(false);
  const [loanPrincipals, setLoanPrincipals] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const offer of LOAN_OFFERS) {
      initial[offer.id] = String(offer.minPrincipal);
    }
    return initial;
  });

  const bankBalance = state.finance.bankBalance;
  const businessAssets = calculateBusinessAssetsValue(state);
  const investmentValue = calculateInvestmentPortfolioValue(state);
  const totalAssets = calculateTotalAssets(state);
  const totalLiabilities = calculateTotalLiabilities(state);
  const netWorth = calculateNetWorth(state);
  const borrowingLimit = calculateBorrowingLimit(state);
  const remainingCredit = Math.max(0, borrowingLimit - totalLiabilities);

  const grossRevenue = calculateTotalGrossRevenuePerSec(state);
  const operatingCosts = calculateTotalOperatingCostPerSec(state);
  const hrMods = calculateHRModifiers(state);
  const researchMods = calculateResearchModifiers(state);
  const payrollPerSec = hrMods.payrollPerSec;
  const taxPerSec = calculateTotalTaxPerSec(state);
  const globalSummary = calculateGlobalExpansionSummary(state);
  const maBonus = calculatePlayerMaBonus(state);
  const netProfit = calculateNetCashFlowPerSec(state);
  const effectiveBankYieldPct =
    state.finance.bankYieldRatePerMin *
    hrMods.bankYieldBonusMultiplier *
    researchMods.bankYieldMultiplier *
    100;

  const macro = state.finance.macro;
  const macroConfig = getMacroPhaseConfig(macro.phase);
  const macroRemaining = Math.max(0, macro.phaseDurationSeconds - macro.phaseElapsedSeconds);
  const macroProgressPct = Math.min(
    100,
    (macro.phaseElapsedSeconds / Math.max(1, macro.phaseDurationSeconds)) * 100
  );

  const filteredHistory = useMemo(() => {
    const history = state.finance.history;
    const cutoffSec = RANGE_SECONDS[timeRange];
    if (cutoffSec === null || history.length === 0) return history;
    const latestTs = history[history.length - 1].timestamp;
    const minTs = latestTs - cutoffSec * 1000;
    const sliced = history.filter((h) => h.timestamp >= minTs);
    return sliced.length > 0 ? sliced : history.slice(-1);
  }, [state.finance.history, timeRange]);

  const ownedReports = useMemo(
    () =>
      ALL_BUSINESSES.filter((b) => (state.businesses[b.id]?.owned ?? 0) > 0)
        .map((biz) => ({
          biz,
          report: getBusinessFinancialReport(biz, state),
        }))
        .sort((a, b) => b.report.netProfitPerSec - a.report.netProfitPerSec),
    [state]
  );

  const filteredTransactions = useMemo(
    () =>
      state.finance.transactions.filter((tx) => matchesLedgerFilter(tx.category, ledgerFilter)),
    [state.finance.transactions, ledgerFilter]
  );

  const parsedBankAmount = Number(bankAmountInput);
  const bankAmountValid = Number.isFinite(parsedBankAmount) && parsedBankAmount > 0;
  const hasOverdueLoan = state.finance.loans.some((l) => l.missedPayments > 0);

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Page Header Banner */}
      <section className="relative overflow-hidden rounded-xl border border-slate-800/80 bg-[#0D1628]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative z-10 lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-white">Corporate Finance</h1>
              <p className="text-sm text-slate-300 mt-1 max-w-2xl">
                Treasury banking, credit facilities, capital markets, taxes, and economic cycle reporting
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Finance sections"
              className="flex items-center gap-1 p-1 rounded-xl bg-[#0A1222]/90 border border-slate-800/80 overflow-x-auto max-w-full self-start"
            >
              {SUB_TABS.map((t) => {
                const active = subTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`finance-tab-${t.id}`}
                    onClick={() => setSubTab(t.id)}
                    className={`px-3 sm:px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative lg:col-span-4 h-24 lg:h-auto lg:min-h-full overflow-hidden bg-slate-950">
            {!bannerImgError ? (
              <img
                src={financeBannerImg}
                alt="Architectural dark navy corporate treasury vault interior"
                referrerPolicy="no-referrer"
                onError={() => setBannerImgError(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0F2438] via-[#0B1526] to-[#162744]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#0D1628] via-[#0D1628]/45 to-transparent hidden lg:block" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D1628] via-transparent to-transparent lg:hidden" />
          </div>
        </div>
      </section>

      {/* Fictional Currency Transparency Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-800/80 bg-[#0A1324] px-4 py-3 text-xs text-slate-400">
        <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Simulated Game Economy: All balances, bank yields, loans, investments, and tax rates shown here use fictional in-game currency only. No real money or external accounts are involved.
        </span>
      </div>

      {/* Key Balance Sheet Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Net Worth</p>
          <p
            data-testid="finance-net-worth"
            className={`font-mono-num text-lg sm:text-xl font-bold mt-1 ${
              netWorth >= 0 ? 'text-amber-400' : 'text-rose-400'
            }`}
          >
            {formatCurrency(netWorth)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Total Assets</p>
          <p data-testid="finance-total-assets" className="font-mono-num text-lg sm:text-xl font-bold text-white mt-1">
            {formatCurrency(totalAssets)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Treasury Bank</p>
          <p data-testid="finance-bank-balance" className="font-mono-num text-lg sm:text-xl font-bold text-blue-400 mt-1">
            {formatCurrency(bankBalance)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Liabilities</p>
          <p
            data-testid="finance-liabilities"
            className={`font-mono-num text-lg sm:text-xl font-bold mt-1 ${
              totalLiabilities > 0 ? 'text-rose-400' : 'text-slate-200'
            }`}
          >
            {formatCurrency(totalLiabilities)}
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Net Cash Flow</p>
          <p
            data-testid="finance-net-cashflow"
            className={`font-mono-num text-lg sm:text-xl font-bold mt-1 ${
              netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatRate(netProfit)}
          </p>
        </div>
      </section>

      {/* OVERVIEW TAB */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Historical Performance Chart */}
            <section className="lg:col-span-8 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-white">
                    Financial Performance
                  </h2>
                  <p className="text-xs text-slate-400">
                    Recorded every 5s · Inspect points to view revenue, cost, and tax rates
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-950/60">
                    <button
                      type="button"
                      data-testid="chart-metric-networth"
                      onClick={() => setChartMetric('netWorth')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        chartMetric === 'netWorth'
                          ? 'bg-slate-800 text-amber-400'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Net Worth
                    </button>
                    <button
                      type="button"
                      data-testid="chart-metric-cashflow"
                      onClick={() => setChartMetric('netProfitPerSec')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        chartMetric === 'netProfitPerSec'
                          ? 'bg-slate-800 text-emerald-400'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Cash Flow/s
                    </button>
                  </div>

                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-950/60">
                    {(['1m', '5m', '15m', 'all'] as const).map((range) => (
                      <button
                        key={range}
                        type="button"
                        data-testid={`chart-range-${range}`}
                        onClick={() => setTimeRange(range)}
                        className={`px-2.5 py-1 rounded-md text-xs font-mono-num uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          timeRange === range
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {range}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <FinancialSvgChart snapshots={filteredHistory} metric={chartMetric} />
            </section>

            {/* Macro Cycle + Income Statement Summary */}
            <section className="lg:col-span-4 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                    <Activity className="w-4 h-4 text-blue-400" aria-hidden="true" />
                    <span>Economic Cycle</span>
                  </h2>
                  <span
                    data-testid="macro-phase-label"
                    className={`font-mono-num text-xs font-semibold ${
                      macro.phase === 'Boom' || macro.phase === 'Expansion'
                        ? 'text-emerald-400'
                        : macro.phase === 'Recession'
                          ? 'text-rose-400'
                          : 'text-amber-400'
                    }`}
                  >
                    {macro.phase}
                  </span>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">{macroConfig.summary}</p>

                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-all duration-300"
                    style={{ width: `${macroProgressPct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 font-mono-num">
                  <span>Demand {(macro.demandMultiplier * 100).toFixed(0)}%</span>
                  <span>Inflation {(macro.inflationMultiplier * 100).toFixed(0)}%</span>
                  <span>Next {formatDuration(macroRemaining)}</span>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800/80 space-y-2.5 text-xs">
                <h3 className="font-semibold text-slate-200">Live Income & Tax Statement</h3>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Gross Revenue</span>
                  <span className="font-mono-num text-white">{formatRate(grossRevenue)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Operating Expenses</span>
                  <span className="font-mono-num text-rose-400">-{formatRate(operatingCosts)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">HR Payroll ({hrMods.headcount} staff)</span>
                  <span data-testid="finance-hr-payroll" className="font-mono-num text-rose-400">
                    -{formatRate(payrollPerSec)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">
                    Corporate Tax ({Math.round(CORPORATE_TAX_RATE * 100)}% &gt; {formatCurrency(SMALL_BUSINESS_TAX_FREE_PROFIT_PER_SEC)}/s
                    {hrMods.taxRateReduction + researchMods.taxRateReduction > 0
                      ? `, -${((hrMods.taxRateReduction + researchMods.taxRateReduction) * 100).toFixed(0)}% relief`
                      : ''})
                  </span>
                  <span className="font-mono-num text-amber-400">-{formatRate(taxPerSec)}</span>
                </div>
                {globalSummary.totalBranchesCount > 0 && (
                  <div className="flex items-center justify-between text-slate-400">
                    <span>
                      Global Branches ({globalSummary.totalBranchesCount} across {globalSummary.unlockedMarketsCount} markets)
                    </span>
                    <span className="font-mono-num text-blue-300">
                      {formatRate(globalSummary.branchNetProfitPerSec)} net
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 font-semibold">
                  <span className="text-slate-200">Net Cash Flow / sec</span>
                  <span className={`font-mono-num ${netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {formatRate(netProfit)}
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Asset Breakdown + Lifetime Finance Totals */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-white">Balance Sheet Composition</h2>
              <div className="divide-y divide-slate-800/80 text-sm">
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-400">Liquid Cash</span>
                  <span className="font-mono-num text-emerald-400 font-medium">{formatCurrency(state.cash)}</span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-400">Treasury Bank Deposit</span>
                  <span className="font-mono-num text-blue-400 font-medium">{formatCurrency(bankBalance)}</span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-400">Investment Portfolio</span>
                  <span className="font-mono-num text-white font-medium">{formatCurrency(investmentValue)}</span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-400">Business Equity Value</span>
                  <span className="font-mono-num text-white font-medium">{formatCurrency(businessAssets)}</span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-400">International Branches</span>
                  <span data-testid="finance-branch-equity" className="font-mono-num text-blue-300 font-medium">
                    {formatCurrency(globalSummary.branchAssetValue)}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-400">Corporate M&amp;A Equity</span>
                  <span data-testid="finance-ma-equity" className="font-mono-num text-amber-300 font-medium">
                    {formatCurrency(maBonus.estimatedMaAssetValue)}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-400">Outstanding Debt</span>
                  <span className="font-mono-num text-rose-400 font-medium">-{formatCurrency(totalLiabilities)}</span>
                </div>
                <div className="pt-3 flex items-center justify-between font-semibold">
                  <span className="text-white">Net Worth</span>
                  <span className="font-mono-num text-amber-400">{formatCurrency(netWorth)}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <p className="text-slate-400">Interest Earned</p>
                  <p className="font-mono-num text-blue-400 font-semibold mt-0.5">
                    {formatCurrency(state.finance.totalInterestEarned)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Dividends</p>
                  <p className="font-mono-num text-emerald-400 font-semibold mt-0.5">
                    {formatCurrency(state.finance.totalDividendsReceived)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Payroll Paid</p>
                  <p className="font-mono-num text-rose-400 font-semibold mt-0.5">
                    {formatCurrency(state.hr.totalPayrollPaid)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Taxes Paid</p>
                  <p className="font-mono-num text-amber-400 font-semibold mt-0.5">
                    {formatCurrency(state.finance.totalTaxesPaid)}
                  </p>
                </div>
              </div>
            </section>

            {/* Business-Level Financial Breakdown */}
            <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-white">
                  Business P&L Breakdown
                </h2>
                <span className="font-mono-num text-xs text-slate-400">
                  {ownedReports.length} active lines
                </span>
              </div>

              {ownedReports.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">
                  Own at least one business to inspect per-unit gross revenue, expenses, and ROI.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-3 font-medium">Business</th>
                        <th className="py-2 px-2 font-medium text-right">Revenue</th>
                        <th className="py-2 px-2 font-medium text-right">Expenses</th>
                        <th className="py-2 px-2 font-medium text-right">Net/s</th>
                        <th className="py-2 pl-2 font-medium text-right">ROI/hr</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {ownedReports.slice(0, 12).map(({ biz, report }) => (
                        <tr key={biz.id} className="hover:bg-slate-800/30">
                          <td className="py-2.5 pr-3">
                            <span className="font-medium text-slate-100">{biz.name}</span>
                            <span className="text-slate-500 ml-1.5 font-mono-num">
                              ×{report.owned}{report.isShutdown ? ' · Paused' : ''}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-num text-slate-200">
                            {formatRate(report.grossRevenuePerSec)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-num text-rose-400">
                            -{formatRate(report.operatingCostPerSec)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-num text-emerald-400 font-semibold">
                            {formatRate(report.netProfitPerSec)}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono-num text-amber-400">
                            {report.roiPerHourPct.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* BANKING & LOANS TAB */}
      {subTab === 'banking' && (
        <div className="space-y-6">
          {/* Corporate Treasury Bank */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                  <Landmark className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold text-white">
                    Corporate Treasury Reserve
                  </h2>
                  <p className="text-xs text-slate-400">
                    Yield: <span className="font-mono-num text-blue-400">+{effectiveBankYieldPct.toFixed(2)}%/min</span> · Credited every 10s · Total earned: <span className="font-mono-num text-emerald-400">{formatCurrency(state.finance.totalInterestEarned)}</span>
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-xs text-slate-400">Reserve Balance</p>
                <p className="font-mono-num text-xl font-bold text-blue-400">
                  {formatCurrency(bankBalance)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end pt-2 border-t border-slate-800/80">
              <div className="lg:col-span-5 space-y-1.5">
                <label htmlFor="bank-transfer-amount" className="block text-xs font-medium text-slate-300">
                  Transfer Amount (In-Game $)
                </label>
                <input
                  id="bank-transfer-amount"
                  data-testid="bank-amount-input"
                  type="number"
                  min={1}
                  step="any"
                  value={bankAmountInput}
                  onChange={(e) => setBankAmountInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="lg:col-span-4 flex items-center gap-1.5">
                {[0.25, 0.5].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => {
                      const basis = state.cash > 0 ? state.cash : bankBalance;
                      const amt = Math.max(1, Math.floor(basis * pct * 100) / 100);
                      setBankAmountInput(String(amt));
                    }}
                    className="flex-1 py-2.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono-num text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {Math.round(pct * 100)}%
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const amt = Math.max(0, Math.floor(state.cash * 100) / 100);
                    setBankAmountInput(String(amt > 0 ? amt : 1));
                  }}
                  className="flex-1 py-2.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono-num text-emerald-300 transition-colors cursor-pointer whitespace-nowrap"
                >
                  All Cash
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const amt = Math.max(0, Math.floor(bankBalance * 100) / 100);
                    setBankAmountInput(String(amt > 0 ? amt : 1));
                  }}
                  className="flex-1 py-2.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono-num text-blue-300 transition-colors cursor-pointer whitespace-nowrap"
                >
                  All Bank
                </button>
              </div>

              <div className="lg:col-span-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="bank-deposit-btn"
                  disabled={!bankAmountValid || state.cash + 1e-6 < parsedBankAmount}
                  onClick={() => bankAmountValid && onDeposit(parsedBankAmount)}
                  className="py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  <span>Deposit</span>
                </button>
                <button
                  type="button"
                  data-testid="bank-withdraw-btn"
                  disabled={!bankAmountValid || bankBalance + 1e-6 < parsedBankAmount}
                  onClick={() => bankAmountValid && onWithdraw(parsedBankAmount)}
                  className="py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <ArrowDownLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Withdraw</span>
                </button>
              </div>
            </div>
          </section>

          {/* Credit Facilities & Active Loans */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Loan Offers */}
            <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-amber-400" aria-hidden="true" />
                    <span>Credit Facilities</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Max {MAX_ACTIVE_LOANS} active loans · Installments auto-debit every 15s (missed payments incur a +2% fee)
                  </p>
                </div>
                <div className="text-left sm:text-right text-xs shrink-0">
                  <p className="text-slate-400">Available Credit</p>
                  <p className="font-mono-num text-sm font-bold text-amber-400 whitespace-nowrap">
                    {formatCurrency(remainingCredit)} / {formatCurrency(borrowingLimit)}
                  </p>
                </div>
              </div>

              {hasOverdueLoan && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                  An active loan has missed payments. Repay or pay off the overdue facility before borrowing again.
                </div>
              )}

              <div className="divide-y divide-slate-800/80">
                {LOAN_OFFERS.map((offer) => {
                  const rawPrincipal = Number(loanPrincipals[offer.id] ?? offer.minPrincipal);
                  const validPrincipal =
                    Number.isFinite(rawPrincipal) &&
                    rawPrincipal >= offer.minPrincipal &&
                    rawPrincipal <= offer.maxPrincipal;
                  const canAffordLimit = validPrincipal && rawPrincipal <= remainingCredit + 1e-6;
                  const canTake =
                    validPrincipal &&
                    canAffordLimit &&
                    state.finance.loans.length < MAX_ACTIVE_LOANS &&
                    !hasOverdueLoan;
                  const estTotal = validPrincipal ? rawPrincipal * (1 + offer.interestRate) : 0;
                  const estInstallment = estTotal / offer.installments;

                  return (
                    <div key={offer.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h3 className="font-semibold text-white">{offer.name}</h3>
                          <p className="text-xs text-slate-400">{offer.description}</p>
                        </div>
                        <span className="font-mono-num text-xs text-amber-400 whitespace-nowrap shrink-0">
                          {(offer.interestRate * 100).toFixed(0)}% flat · {offer.installments} payments
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <div className="flex-1">
                          <label htmlFor={`principal-${offer.id}`} className="sr-only">
                            {offer.name} principal amount
                          </label>
                          <input
                            id={`principal-${offer.id}`}
                            data-testid={`loan-input-${offer.id}`}
                            type="number"
                            min={offer.minPrincipal}
                            max={offer.maxPrincipal}
                            value={loanPrincipals[offer.id] ?? String(offer.minPrincipal)}
                            onChange={(e) =>
                              setLoanPrincipals((prev) => ({ ...prev, [offer.id]: e.target.value }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-mono-num text-white focus:border-blue-500 focus:outline-none"
                          />
                          <p className="text-[11px] text-slate-400 mt-1 font-mono-num">
                            Range {formatCurrency(offer.minPrincipal)} – {formatCurrency(offer.maxPrincipal)} · Est. {formatCurrency(estInstallment)} / 15s
                          </p>
                        </div>

                        <button
                          type="button"
                          data-testid={`loan-take-${offer.id}`}
                          disabled={!canTake}
                          onClick={() => canTake && onTakeLoan(offer.id, rawPrincipal)}
                          className="px-4 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                        >
                          Borrow {validPrincipal ? formatCurrency(rawPrincipal) : 'Capital'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Active Loans */}
            <section className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-white">Active Loans</h2>
                <span className="font-mono-num text-xs text-slate-400">
                  {state.finance.loans.length} / {MAX_ACTIVE_LOANS}
                </span>
              </div>

              {state.finance.loans.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-sm text-slate-300 font-medium">Debt-Free Balance Sheet</p>
                  <p className="text-xs text-slate-400">
                    No active credit facilities. Borrow from the offers on the left to accelerate expansion.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {state.finance.loans.map((loan) => {
                    const nextPayment = Math.min(loan.remainingBalance, loan.installmentAmount);
                    const canPayInstallment = state.cash + 1e-6 >= nextPayment;
                    const canPayFull = state.cash + 1e-6 >= loan.remainingBalance;
                    return (
                      <div key={loan.id} data-testid={`active-loan-${loan.id}`} className="py-4 first:pt-1 last:pb-1 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-semibold text-white text-sm">{loan.name}</h3>
                            <p className="text-xs text-slate-400 font-mono-num mt-0.5">
                              {loan.paidInstallments}/{loan.totalInstallments} paid · Due in {Math.max(0, Math.ceil(loan.secondsUntilNextDue))}s
                            </p>
                            {loan.missedPayments > 0 && (
                              <p className="text-xs text-rose-400 font-medium mt-0.5">
                                {loan.missedPayments} missed payment(s) · +2% penalty applied
                              </p>
                            )}
                          </div>
                          <span className="font-mono-num text-sm font-bold text-rose-400">
                            {formatCurrency(loan.remainingBalance)}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={!canPayInstallment}
                            onClick={() => onRepayLoan(loan.id, false)}
                            className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-xs font-semibold text-slate-100 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            Pay {formatCurrency(nextPayment)}
                          </button>
                          <button
                            type="button"
                            data-testid={`loan-payoff-${loan.id}`}
                            disabled={!canPayFull}
                            onClick={() => onRepayLoan(loan.id, true)}
                            className="py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-xs font-bold text-slate-950 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            Pay Off Full
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* INVESTMENTS TAB */}
      {subTab === 'investments' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Capital Markets & Dividends
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Prices update and dividends pay out to Cash every 10s according to risk profile and macroeconomic cycle ({macro.phase}).
              </p>
            </div>
            <div className="flex items-center gap-6 shrink-0">
              <div>
                <p className="text-xs text-slate-400">Portfolio Value</p>
                <p data-testid="portfolio-value" className="font-mono-num text-lg font-bold text-white">
                  {formatCurrency(investmentValue)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Dividends Earned</p>
                <p className="font-mono-num text-lg font-bold text-emerald-400">
                  {formatCurrency(state.finance.totalDividendsReceived)}
                </p>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {INVESTMENT_INSTRUMENTS.map((inst) => {
              const holding = state.finance.investments[inst.id];
              const price = holding?.currentPrice ?? inst.basePrice;
              const prevPrice = holding?.previousPrice ?? inst.basePrice;
              const deltaPct = prevPrice > 0 ? ((price - prevPrice) / prevPrice) * 100 : 0;
              const units = holding?.units ?? 0;
              const avgCost = holding?.avgCostPerUnit ?? 0;
              const positionValue = units * price;
              const unrealized = units > 0 ? (price - avgCost) * units : 0;

              return (
                <section
                  key={inst.id}
                  data-testid={`investment-card-${inst.id}`}
                  className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                          <span className="font-mono-num font-bold text-blue-400">{inst.ticker}</span>
                          <span aria-hidden="true">·</span>
                          <span>{inst.category}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              inst.risk === 'High'
                                ? 'text-rose-400 font-medium'
                                : inst.risk === 'Medium'
                                  ? 'text-amber-400 font-medium'
                                  : 'text-emerald-400 font-medium'
                            }
                          >
                            {inst.risk} Risk
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num text-slate-300">
                            Div +{(inst.dividendYieldPerCycle * 100).toFixed(1)}%/10s
                          </span>
                        </div>
                        <h3 className="font-display text-base font-semibold text-white mt-0.5">
                          {inst.name}
                        </h3>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono-num text-lg font-bold text-white">
                          {formatCurrency(price)}
                        </p>
                        <p
                          className={`font-mono-num text-xs flex items-center justify-end gap-1 ${
                            deltaPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {deltaPct >= 0 ? (
                            <TrendingUp className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <TrendingDown className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>
                            {deltaPct >= 0 ? '+' : ''}
                            {deltaPct.toFixed(2)}%
                          </span>
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed">{inst.description}</p>
                  </div>

                  <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-800/80 text-xs">
                    <div>
                      <p className="text-slate-400">Held Shares</p>
                      <p data-testid={`investment-units-${inst.id}`} className="font-mono-num text-white font-semibold mt-0.5">
                        {units.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Position Value</p>
                      <p className="font-mono-num text-white font-semibold mt-0.5">
                        {formatCurrency(positionValue)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Unrealized P&L</p>
                      <p
                        className={`font-mono-num font-semibold mt-0.5 ${
                          unrealized > 0
                            ? 'text-emerald-400'
                            : unrealized < 0
                              ? 'text-rose-400'
                              : 'text-slate-300'
                        }`}
                      >
                        {unrealized >= 0 ? '+' : ''}
                        {formatCurrency(unrealized)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    <div className="grid grid-cols-3 gap-2">
                      {[1, 10, 50].map((qty) => {
                        const cost = price * qty;
                        const canBuy = state.cash + 1e-6 >= cost;
                        return (
                          <button
                            key={qty}
                            type="button"
                            data-testid={`investment-buy-${inst.id}-${qty}`}
                            disabled={!canBuy}
                            onClick={() => onBuyInvestment(inst.id, qty)}
                            className="py-2 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            Buy {qty}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {[1, 10].map((qty) => (
                        <button
                          key={qty}
                          type="button"
                          data-testid={`investment-sell-${inst.id}-${qty}`}
                          disabled={units < qty}
                          onClick={() => onSellInvestment(inst.id, qty)}
                          className="py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-slate-100 text-xs font-semibold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          Sell {qty}
                        </button>
                      ))}
                      <button
                        type="button"
                        data-testid={`investment-sell-all-${inst.id}`}
                        disabled={units <= 0}
                        onClick={() => units > 0 && onSellInvestment(inst.id, units)}
                        className="py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-rose-300 text-xs font-semibold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        Sell All
                      </button>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* LEDGER TAB */}
      {subTab === 'ledger' && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Receipt className="w-5 h-5 text-blue-400" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Transaction Ledger</h2>
                <p className="text-xs text-slate-400">
                  Audited record of the latest {state.finance.transactions.length} financial events
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950/60 overflow-x-auto max-w-full">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'business', label: 'Businesses' },
                  { id: 'global', label: 'Global' },
                  { id: 'research', label: 'R&D & Rewards' },
                  { id: 'banking', label: 'Treasury' },
                  { id: 'loans', label: 'Loans' },
                  { id: 'investments', label: 'Markets' },
                  { id: 'hr', label: 'HR & Payroll' },
                  { id: 'taxes', label: 'Other' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  data-testid={`ledger-filter-${f.id}`}
                  onClick={() => setLedgerFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    ledgerFilter === f.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Building2 className="w-7 h-7 text-slate-600 mx-auto" aria-hidden="true" />
              <p className="text-sm text-slate-300 font-medium">No transactions recorded in this category yet</p>
              <p className="text-xs text-slate-400">
                Purchase a business, transfer treasury funds, originate a loan, or trade market shares to populate the ledger.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table data-testid="finance-ledger-table" className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">Time</th>
                    <th className="py-2 px-2 font-medium">Category</th>
                    <th className="py-2 px-2 font-medium">Description</th>
                    <th className="py-2 pl-2 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3 font-mono-num text-slate-400 whitespace-nowrap">
                        {formatTimeStamp(tx.timestamp)}
                      </td>
                      <td className="py-2.5 px-2 text-slate-300 whitespace-nowrap">
                        {formatCategoryLabel(tx.category)}
                      </td>
                      <td className="py-2.5 px-2 text-slate-100">{tx.description}</td>
                      <td
                        className={`py-2.5 pl-2 text-right font-mono-num font-semibold whitespace-nowrap ${
                          tx.amount > 0
                            ? 'text-emerald-400'
                            : tx.amount < 0
                              ? 'text-rose-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {tx.amount > 0 ? `+${formatCurrency(tx.amount)}` : formatCurrency(tx.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
