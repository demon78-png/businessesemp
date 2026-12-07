import { useId, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CreditCard,
  Info,
  Landmark,
  Receipt,
  Scale,
  TrendingDown,
  TrendingUp,
  Wallet,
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
import financeBannerImg from '../assets/images/finance_treasury_vault_1796554197679.webp';
import {
  formatPlainInputAmount,
  parsePositiveAmountInput,
  validateLoanPrincipalInput,
} from './finance/financeHelpers';
import { EmptyState, HoldToBuyButton, MetricCard, NumberDisplay, SectionCard, StatusBadge } from './ui';
import type { StatusTone } from './ui';

interface FinanceViewProps {
  state: GameState;
  onDeposit: (amount: number) => void;
  onWithdraw: (amount: number) => void;
  onTakeLoan: (offerId: string, principal: number) => void;
  onRepayLoan: (loanId: string, payFull: boolean) => void;
  onBuyInvestment: (instrumentId: string, units: number) => boolean | void;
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
      return 'Global';
    case 'research':
      return 'R&D';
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
      return 'Payroll';
    case 'tax':
      return 'Tax';
    case 'prestige':
      return 'Prestige';
    case 'offline_claim':
      return 'Offline';
    case 'multiplayer_syndicate':
      return 'Multiplayer';
    case 'corporate_ma':
      return 'M&A';
    default:
      return category;
  }
}

function getMacroTone(phase: string): StatusTone {
  switch (phase) {
    case 'Boom':
    case 'Expansion':
      return 'positive';
    case 'Recession':
    case 'Contraction':
      return 'negative';
    default:
      return 'warning';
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
  const gradId = useId().replace(/:/g, '');

  const width = 680;
  const height = 220;
  const padLeft = 82;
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

  const strokeColor = metric === 'netWorth' ? '#D6AD55' : '#19C995';

  if (coords.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
        Snapshots are captured every 5 seconds while your empire runs.
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {activePoint && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-2.5">
            <span className="font-mono-num text-[var(--text-primary)] font-semibold">
              {metric === 'netWorth'
                ? formatCurrency(activePoint.val)
                : formatRate(activePoint.val)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatTimeStamp(activePoint.snap.timestamp)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 font-mono-num">
            <span>Rev {formatRate(activePoint.snap.grossRevenuePerSec)}</span>
            <span aria-hidden="true">·</span>
            <span>Exp {formatRate(activePoint.snap.operatingCostPerSec)}</span>
            <span aria-hidden="true">·</span>
            <span>Tax {formatRate(activePoint.snap.taxPerSec)}</span>
          </div>
        </div>
      )}

      <div className="w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-2">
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
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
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
                stroke="rgba(154, 170, 192, 0.14)"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                fill="#9AAAC0"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {metric === 'netWorth' ? formatCurrency(tick.value) : formatRate(tick.value)}
              </text>
            </g>
          ))}

          {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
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
                stroke="rgba(244, 247, 252, 0.22)"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="4.5"
                fill={strokeColor}
                stroke="#0D1729"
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
              onPointerDown={() => setHoverIdx(idx)}
            />
          ))}

          {coords.length >= 2 && (
            <>
              <text
                x={padLeft}
                y={height - 6}
                fill="#9AAAC0"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatTimeStamp(coords[0].snap.timestamp)}
              </text>
              <text
                x={width - padRight}
                y={height - 6}
                textAnchor="end"
                fill="#9AAAC0"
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
      initial[offer.id] = formatPlainInputAmount(offer.minPrincipal, 0);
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

  const ledgerSummary = useMemo(() => {
    let inflows = 0;
    let outflows = 0;
    for (const tx of filteredTransactions) {
      if (tx.amount > 0) inflows += tx.amount;
      else if (tx.amount < 0) outflows += Math.abs(tx.amount);
    }
    return { inflows, outflows };
  }, [filteredTransactions]);

  const bankParse = parsePositiveAmountInput(bankAmountInput);
  const parsedBankAmount = bankParse.amount;
  const bankAmountValid = bankParse.valid;
  const canDeposit = bankAmountValid && state.cash + 1e-6 >= parsedBankAmount;
  const canWithdraw = bankAmountValid && bankBalance + 1e-6 >= parsedBankAmount;
  const hasOverdueLoan = state.finance.loans.some((l) => l.missedPayments > 0);

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Page Header Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative z-10 lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-tight text-[var(--text-primary)]">
                Corporate Finance
              </h1>
              <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-2xl leading-relaxed">
                Treasury banking, credit facilities, capital markets, taxes, and economic cycle reporting.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Finance sections"
              className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-x-auto max-w-full self-start"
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
                        ? 'bg-[var(--accent-blue)] text-[#080F20] font-bold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative lg:col-span-4 h-24 lg:h-auto lg:min-h-full overflow-hidden bg-[var(--bg-primary)]">
            {!bannerImgError ? (
              <img
                src={financeBannerImg}
                alt="Architectural dark navy corporate treasury vault interior"
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                onError={() => setBannerImgError(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0F2438] via-[#0B1526] to-[#162744]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[var(--surface-card)] via-[#111F33]/55 to-transparent hidden lg:block" />
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-card)] via-transparent to-transparent lg:hidden" />
          </div>
        </div>
      </section>

      {/* Fictional Currency Transparency Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-3 text-xs text-[var(--text-secondary)]">
        <Info className="w-4 h-4 text-[var(--accent-blue)] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Simulated Game Economy: All balances, bank yields, loans, investments, and tax rates shown here use fictional in-game currency only. No real money or external accounts are involved.
        </span>
      </div>

      {/* Key Balance Sheet Strip */}
      <section aria-label="Balance sheet summary" className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <MetricCard
          label="Net Worth"
          value={<NumberDisplay value={netWorth} inspectable />}
          testId="finance-net-worth"
          tone={netWorth >= 0 ? 'gold' : 'negative'}
          icon={<Scale className="w-4 h-4" />}
        />
        <MetricCard
          label="Total Assets"
          value={<NumberDisplay value={totalAssets} inspectable />}
          testId="finance-total-assets"
          tone="neutral"
          icon={<Wallet className="w-4 h-4" />}
        />
        <MetricCard
          label="Treasury Bank"
          value={<NumberDisplay value={bankBalance} inspectable />}
          testId="finance-bank-balance"
          tone="blue"
          icon={<Landmark className="w-4 h-4" />}
        />
        <MetricCard
          label="Liabilities"
          value={<NumberDisplay value={totalLiabilities} inspectable />}
          testId="finance-liabilities"
          tone={totalLiabilities > 0 ? 'negative' : 'neutral'}
          icon={<CreditCard className="w-4 h-4" />}
        />
        <MetricCard
          label="Net Cash Flow"
          value={<NumberDisplay value={netProfit} kind="rate" inspectable />}
          testId="finance-net-cashflow"
          tone={netProfit >= 0 ? 'positive' : 'negative'}
          className="col-span-2 lg:col-span-1"
          icon={<TrendingUp className="w-4 h-4" />}
        />
      </section>

      {/* OVERVIEW TAB */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Historical Performance Chart */}
            <SectionCard
              title="Financial Performance"
              description="Recorded every 5s · Inspect points to view revenue, cost, and tax rates"
              className="lg:col-span-8 flex flex-col justify-between"
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)]">
                    <button
                      type="button"
                      data-testid="chart-metric-networth"
                      onClick={() => setChartMetric('netWorth')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        chartMetric === 'netWorth'
                          ? 'bg-[var(--surface-elevated)] text-[var(--accent-gold)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                          ? 'bg-[var(--surface-elevated)] text-[var(--accent-emerald)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Cash Flow/s
                    </button>
                  </div>

                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)]">
                    {(['1m', '5m', '15m', 'all'] as const).map((range) => (
                      <button
                        key={range}
                        type="button"
                        data-testid={`chart-range-${range}`}
                        onClick={() => setTimeRange(range)}
                        className={`px-2.5 py-1 rounded-md text-xs font-mono-num uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          timeRange === range
                            ? 'bg-[var(--accent-blue)] text-[#080F20] font-bold'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {range}
                      </button>
                    ))}
                  </div>
                </div>
              }
            >
              <FinancialSvgChart snapshots={filteredHistory} metric={chartMetric} />
            </SectionCard>

            {/* Macro Cycle + Income Statement Summary */}
            <SectionCard
              className="lg:col-span-4 flex flex-col justify-between"
              contentClassName="flex flex-col justify-between gap-5 h-full"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--text-primary)] flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[var(--accent-blue)]" aria-hidden="true" />
                    <span>Economic Cycle</span>
                  </h2>
                  <StatusBadge
                    testId="macro-phase-label"
                    label={macro.phase}
                    tone={getMacroTone(macro.phase)}
                  />
                </div>

                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {macroConfig.summary}
                </p>

                <div
                  className="w-full h-2 rounded-full bg-[var(--bg-secondary)] overflow-hidden"
                  role="progressbar"
                  aria-label="Macro cycle progress"
                  aria-valuenow={Math.round(macroProgressPct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full bg-[var(--accent-blue)] transition-all duration-300"
                    style={{ width: `${macroProgressPct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)] font-mono-num">
                  <span>Demand {(macro.demandMultiplier * 100).toFixed(0)}%</span>
                  <span>Inflation {(macro.inflationMultiplier * 100).toFixed(0)}%</span>
                  <span>Next {formatDuration(macroRemaining)}</span>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5 text-xs">
                <h3 className="font-semibold text-[var(--text-primary)]">
                  Live Income &amp; Tax Statement
                </h3>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Gross Revenue</span>
                  <NumberDisplay value={grossRevenue} kind="rate" className="text-[var(--text-primary)]" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Operating Expenses</span>
                  <span className="font-mono-num text-[var(--status-negative)]">
                    -{formatRate(operatingCosts)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">
                    HR Payroll ({hrMods.headcount} staff)
                  </span>
                  <span data-testid="finance-hr-payroll" className="font-mono-num text-[var(--status-negative)]">
                    -{formatRate(payrollPerSec)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">
                    Corp Tax ({Math.round(CORPORATE_TAX_RATE * 100)}% &gt;{' '}
                    {formatCurrency(SMALL_BUSINESS_TAX_FREE_PROFIT_PER_SEC)}/s
                    {hrMods.taxRateReduction + researchMods.taxRateReduction > 0
                      ? `, -${((hrMods.taxRateReduction + researchMods.taxRateReduction) * 100).toFixed(0)}% relief`
                      : ''})
                  </span>
                  <span className="font-mono-num text-[var(--accent-gold)]">
                    -{formatRate(taxPerSec)}
                  </span>
                </div>
                {globalSummary.totalBranchesCount > 0 && (
                  <div className="flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                    <span>
                      Global Branches ({globalSummary.totalBranchesCount} across{' '}
                      {globalSummary.unlockedMarketsCount} markets)
                    </span>
                    <span className="font-mono-num text-[var(--accent-blue)]">
                      {formatRate(globalSummary.branchNetProfitPerSec)} net
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] font-semibold">
                  <span className="text-[var(--text-primary)]">Net Cash Flow / sec</span>
                  <span
                    className={`font-mono-num ${
                      netProfit >= 0 ? 'text-[var(--status-positive)]' : 'text-[var(--status-negative)]'
                    }`}
                  >
                    {formatRate(netProfit)}
                  </span>
                </div>
              </div>
            </SectionCard>
          </div>

          {/* Asset Breakdown + Business P&L */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <SectionCard title="Balance Sheet Composition" className="lg:col-span-5" contentClassName="space-y-4">
              <div className="divide-y divide-[var(--border-subtle)]/70 text-sm">
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Liquid Cash</span>
                  <NumberDisplay value={state.cash} inspectable className="text-[var(--accent-emerald)] font-medium" />
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Treasury Bank Deposit</span>
                  <NumberDisplay value={bankBalance} inspectable className="text-[var(--accent-blue)] font-medium" />
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Investment Portfolio</span>
                  <NumberDisplay value={investmentValue} inspectable className="text-[var(--text-primary)] font-medium" />
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Business Equity Value</span>
                  <NumberDisplay value={businessAssets} inspectable className="text-[var(--text-primary)] font-medium" />
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">International Branches</span>
                  <span data-testid="finance-branch-equity" className="font-mono-num text-[var(--accent-blue)] font-medium">
                    <NumberDisplay value={globalSummary.branchAssetValue} inspectable />
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Corporate M&amp;A Equity</span>
                  <span data-testid="finance-ma-equity" className="font-mono-num text-[var(--accent-gold)] font-medium">
                    <NumberDisplay value={maBonus.estimatedMaAssetValue} inspectable />
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Outstanding Debt</span>
                  <span className="font-mono-num text-[var(--status-negative)] font-medium">
                    -{formatCurrency(totalLiabilities)}
                  </span>
                </div>
                <div className="pt-3 flex items-center justify-between gap-2 font-semibold">
                  <span className="text-[var(--text-primary)]">Net Worth</span>
                  <NumberDisplay value={netWorth} inspectable className="text-[var(--accent-gold)]" />
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--border-subtle)] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <p className="text-[var(--text-secondary)]">Interest Earned</p>
                  <p className="font-mono-num text-[var(--accent-blue)] font-semibold mt-0.5">
                    {formatCurrency(state.finance.totalInterestEarned)}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-secondary)]">Dividends</p>
                  <p className="font-mono-num text-[var(--accent-emerald)] font-semibold mt-0.5">
                    {formatCurrency(state.finance.totalDividendsReceived)}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-secondary)]">Payroll Paid</p>
                  <p className="font-mono-num text-[var(--status-negative)] font-semibold mt-0.5">
                    {formatCurrency(state.hr.totalPayrollPaid)}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-secondary)]">Taxes Paid</p>
                  <p className="font-mono-num text-[var(--accent-gold)] font-semibold mt-0.5">
                    {formatCurrency(state.finance.totalTaxesPaid)}
                  </p>
                </div>
              </div>
            </SectionCard>

            <SectionCard
              title="Business P&L Breakdown"
              className="lg:col-span-7"
              action={
                <span className="font-mono-num text-xs text-[var(--text-secondary)]">
                  {ownedReports.length} active {ownedReports.length === 1 ? 'line' : 'lines'}
                </span>
              }
            >
              {ownedReports.length === 0 ? (
                <EmptyState
                  icon={<Building2 className="w-5 h-5" />}
                  title="No Active Business Lines"
                  description="Own at least one business to inspect per-unit gross revenue, expenses, and ROI."
                />
              ) : (
                <div className="overflow-x-auto -mx-2 px-2">
                  <table className="w-full min-w-[460px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <th className="py-2 pr-3 font-medium">Business</th>
                        <th className="py-2 px-2 font-medium text-right">Revenue</th>
                        <th className="py-2 px-2 font-medium text-right">Expenses</th>
                        <th className="py-2 px-2 font-medium text-right">Net/s</th>
                        <th className="py-2 pl-2 font-medium text-right">ROI/hr</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]/60">
                      {ownedReports.slice(0, 12).map(({ biz, report }) => (
                        <tr key={biz.id} className="hover:bg-[var(--surface-elevated)]/50 transition-colors">
                          <td className="py-2.5 pr-3">
                            <span className="font-medium text-[var(--text-primary)]">{biz.name}</span>
                            <span className="text-[var(--text-secondary)] ml-1.5 font-mono-num">
                              ×{report.owned}
                              {report.isShutdown ? ' · Paused' : ''}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-num text-[var(--text-primary)]">
                            {formatRate(report.grossRevenuePerSec)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-num text-[var(--status-negative)]">
                            -{formatRate(report.operatingCostPerSec)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-num text-[var(--status-positive)] font-semibold">
                            {formatRate(report.netProfitPerSec)}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono-num text-[var(--accent-gold)]">
                            {report.roiPerHourPct.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>
          </div>
        </div>
      )}

      {/* BANKING & LOANS TAB */}
      {subTab === 'banking' && (
        <div className="space-y-6">
          {/* Corporate Treasury Bank */}
          <SectionCard contentClassName="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#38A9F4]/12 border border-[#38A9F4]/30 flex items-center justify-center text-[var(--accent-blue)] shrink-0">
                  <Landmark className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                    Corporate Treasury Reserve
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Yield:{' '}
                    <span className="font-mono-num text-[var(--accent-blue)] font-semibold">
                      +{effectiveBankYieldPct.toFixed(2)}%/min
                    </span>{' '}
                    · Credited every 10s · Total earned:{' '}
                    <span className="font-mono-num text-[var(--accent-emerald)] font-semibold">
                      {formatCurrency(state.finance.totalInterestEarned)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-xs text-[var(--text-secondary)]">Reserve Balance</p>
                <p className="font-mono-num text-xl font-bold text-[var(--accent-blue)]">
                  <NumberDisplay value={bankBalance} inspectable />
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end pt-3 border-t border-[var(--border-subtle)]">
              <div className="lg:col-span-5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label htmlFor="bank-transfer-amount" className="font-medium text-[var(--text-primary)]">
                    Transfer Amount (In-Game $)
                  </label>
                  <span className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                    Cash {formatCurrency(state.cash)} · Bank {formatCurrency(bankBalance)}
                  </span>
                </div>
                <input
                  id="bank-transfer-amount"
                  data-testid="bank-amount-input"
                  type="text"
                  inputMode="decimal"
                  value={bankAmountInput}
                  onChange={(e) => setBankAmountInput(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2 text-sm font-mono-num text-[var(--text-primary)] focus:border-[var(--accent-blue)] focus:outline-none"
                />
                {!bankAmountValid && bankParse.error && (
                  <p role="alert" className="text-xs text-[var(--status-negative)] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{bankParse.error}</span>
                  </p>
                )}
              </div>

              <div className="lg:col-span-4 grid grid-cols-4 gap-1.5">
                {[0.25, 0.5].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => {
                      const basis = state.cash > 0 ? state.cash : bankBalance;
                      const amt = Math.max(1, Math.floor(basis * pct * 100) / 100);
                      setBankAmountInput(formatPlainInputAmount(amt));
                    }}
                    className="min-h-[42px] py-2 px-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--accent-blue)] text-xs font-mono-num text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {Math.round(pct * 100)}%
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const amt = Math.max(0, Math.floor(state.cash * 100) / 100);
                    setBankAmountInput(amt > 0 ? formatPlainInputAmount(amt) : '1');
                  }}
                  className="min-h-[42px] py-2 px-2 rounded-lg border border-[#19C995]/30 bg-[#19C995]/10 hover:bg-[#19C995]/20 text-xs font-mono-num text-[var(--accent-emerald)] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  All Cash
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const amt = Math.max(0, Math.floor(bankBalance * 100) / 100);
                    setBankAmountInput(amt > 0 ? formatPlainInputAmount(amt) : '1');
                  }}
                  className="min-h-[42px] py-2 px-2 rounded-lg border border-[#38A9F4]/30 bg-[#38A9F4]/10 hover:bg-[#38A9F4]/20 text-xs font-mono-num text-[var(--accent-blue)] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  All Bank
                </button>
              </div>

              <div className="lg:col-span-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="bank-deposit-btn"
                  disabled={!canDeposit}
                  onClick={() => canDeposit && onDeposit(parsedBankAmount)}
                  className="min-h-[42px] py-2 px-3 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] disabled:bg-[var(--bg-secondary)] disabled:text-[var(--text-secondary)]/60 disabled:border disabled:border-[var(--border-subtle)] text-[#080F20] text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  <span>Deposit</span>
                </button>
                <button
                  type="button"
                  data-testid="bank-withdraw-btn"
                  disabled={!canWithdraw}
                  onClick={() => canWithdraw && onWithdraw(parsedBankAmount)}
                  className="min-h-[42px] py-2 px-3 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] disabled:bg-[var(--bg-secondary)] disabled:text-[var(--text-secondary)]/60 disabled:border disabled:border-[var(--border-subtle)] text-[#080F20] text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <ArrowDownLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Withdraw</span>
                </button>
              </div>
            </div>
          </SectionCard>

          {/* Credit Facilities & Active Loans */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <SectionCard
              className="lg:col-span-7"
              title="Credit Facilities"
              description={`Max ${MAX_ACTIVE_LOANS} active loans · Installments auto-debit every 15s (+2% late penalty if missed)`}
              action={
                <div className="text-left sm:text-right text-xs">
                  <p className="text-[var(--text-secondary)]">Available Credit</p>
                  <p className="font-mono-num text-sm font-bold text-[var(--accent-gold)] whitespace-nowrap">
                    {formatCurrency(remainingCredit)} / {formatCurrency(borrowingLimit)}
                  </p>
                </div>
              }
              contentClassName="space-y-4"
            >
              {hasOverdueLoan && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#F16B75]/40 bg-[#F16B75]/10 px-3.5 py-2.5 text-xs text-[#F68D95]"
                >
                  An active loan has missed payments. Repay or pay off the overdue facility before borrowing again.
                </div>
              )}

              <div className="divide-y divide-[var(--border-subtle)]">
                {LOAN_OFFERS.map((offer) => {
                  const validation = validateLoanPrincipalInput({
                    rawInput: loanPrincipals[offer.id] ?? formatPlainInputAmount(offer.minPrincipal, 0),
                    minPrincipal: offer.minPrincipal,
                    maxPrincipal: offer.maxPrincipal,
                    remainingCredit,
                    activeLoanCount: state.finance.loans.length,
                    maxActiveLoans: MAX_ACTIVE_LOANS,
                    hasOverdueLoan,
                  });
                  const estTotal = validation.valid ? validation.principal * (1 + offer.interestRate) : 0;
                  const estInstallment = estTotal / offer.installments;

                  return (
                    <div key={offer.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h3 className="font-semibold text-[var(--text-primary)]">{offer.name}</h3>
                          <p className="text-xs text-[var(--text-secondary)]">{offer.description}</p>
                        </div>
                        <StatusBadge
                          label={`${(offer.interestRate * 100).toFixed(0)}% flat · ${offer.installments} payments`}
                          tone="gold"
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-3">
                        <div className="flex-1 space-y-1">
                          <label htmlFor={`principal-${offer.id}`} className="sr-only">
                            {offer.name} principal amount
                          </label>
                          <input
                            id={`principal-${offer.id}`}
                            data-testid={`loan-input-${offer.id}`}
                            type="text"
                            inputMode="decimal"
                            value={loanPrincipals[offer.id] ?? formatPlainInputAmount(offer.minPrincipal, 0)}
                            onChange={(e) =>
                              setLoanPrincipals((prev) => ({ ...prev, [offer.id]: e.target.value }))
                            }
                            className="w-full min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2 text-sm font-mono-num text-[var(--text-primary)] focus:border-[var(--accent-blue)] focus:outline-none"
                          />
                          <p className="text-[11px] text-[var(--text-secondary)] font-mono-num">
                            Range {formatCurrency(offer.minPrincipal)} – {formatCurrency(offer.maxPrincipal)} · Est.{' '}
                            {formatCurrency(estInstallment)} / 15s
                          </p>
                          {validation.reason && (
                            <p className="text-[11px] text-[var(--status-warning)]">{validation.reason}</p>
                          )}
                        </div>

                        <button
                          type="button"
                          data-testid={`loan-take-${offer.id}`}
                          disabled={!validation.canTake}
                          onClick={() => validation.canTake && onTakeLoan(offer.id, validation.principal)}
                          className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--accent-gold)] hover:bg-[#E1BC6A] disabled:bg-[var(--bg-secondary)] disabled:text-[var(--text-secondary)]/60 disabled:border disabled:border-[var(--border-subtle)] text-[#080F20] text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                        >
                          Borrow {validation.valid ? formatCurrency(validation.principal) : 'Capital'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </SectionCard>

            {/* Active Loans */}
            <SectionCard
              className="lg:col-span-5"
              title="Active Loans"
              action={
                <span className="font-mono-num text-xs text-[var(--text-secondary)]">
                  {state.finance.loans.length} / {MAX_ACTIVE_LOANS}
                </span>
              }
            >
              {state.finance.loans.length === 0 ? (
                <EmptyState
                  icon={<CreditCard className="w-5 h-5" />}
                  title="Debt-Free Balance Sheet"
                  description="No active credit facilities. Borrow from the offers on the left to accelerate expansion."
                />
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {state.finance.loans.map((loan) => {
                    const nextPayment = Math.min(loan.remainingBalance, loan.installmentAmount);
                    const canPayInstallment = state.cash + 1e-6 >= nextPayment;
                    const canPayFull = state.cash + 1e-6 >= loan.remainingBalance;
                    return (
                      <div key={loan.id} data-testid={`active-loan-${loan.id}`} className="py-4 first:pt-1 last:pb-1 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-semibold text-[var(--text-primary)] text-sm">{loan.name}</h3>
                            <p className="text-xs text-[var(--text-secondary)] font-mono-num mt-0.5">
                              {loan.paidInstallments}/{loan.totalInstallments} paid · Due in{' '}
                              {Math.max(0, Math.ceil(loan.secondsUntilNextDue))}s
                            </p>
                            {loan.missedPayments > 0 && (
                              <p className="text-xs text-[var(--status-negative)] font-medium mt-0.5">
                                {loan.missedPayments} missed payment(s) · +2% penalty applied
                              </p>
                            )}
                          </div>
                          <span className="font-mono-num text-sm font-bold text-[var(--status-negative)]">
                            <NumberDisplay value={loan.remainingBalance} inspectable />
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={!canPayInstallment}
                            onClick={() => onRepayLoan(loan.id, false)}
                            className="min-h-[38px] py-2 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--accent-blue)] disabled:opacity-45 text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            Pay {formatCurrency(nextPayment)}
                          </button>
                          <button
                            type="button"
                            data-testid={`loan-payoff-${loan.id}`}
                            disabled={!canPayFull}
                            onClick={() => onRepayLoan(loan.id, true)}
                            className="min-h-[38px] py-2 px-3 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] disabled:bg-[var(--bg-secondary)] disabled:text-[var(--text-secondary)]/60 text-xs font-bold text-[#080F20] transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            Pay Off Full
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </SectionCard>
          </div>
        </div>
      )}

      {/* INVESTMENTS TAB */}
      {subTab === 'investments' && (
        <div className="space-y-6">
          <SectionCard
            title="Capital Markets & Dividends"
            description={`Prices update and dividends pay out to Cash every 10s according to risk profile and macroeconomic cycle (${macro.phase}).`}
            action={
              <div className="flex items-center gap-6 shrink-0">
                <div>
                  <p className="text-xs text-[var(--text-secondary)]">Portfolio Value</p>
                  <p data-testid="portfolio-value" className="font-mono-num text-lg font-bold text-[var(--text-primary)]">
                    <NumberDisplay value={investmentValue} inspectable />
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[var(--text-secondary)]">Dividends Earned</p>
                  <p className="font-mono-num text-lg font-bold text-[var(--accent-emerald)]">
                    <NumberDisplay value={state.finance.totalDividendsReceived} inspectable />
                  </p>
                </div>
              </div>
            }
          >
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

                const riskTone: StatusTone =
                  inst.risk === 'High' ? 'negative' : inst.risk === 'Medium' ? 'warning' : 'positive';

                return (
                  <article
                    key={inst.id}
                    data-testid={`investment-card-${inst.id}`}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                            <span className="font-mono-num font-bold text-[var(--accent-blue)]">
                              {inst.ticker}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{inst.category}</span>
                            <StatusBadge label={`${inst.risk} Risk`} tone={riskTone} />
                            <span className="font-mono-num text-[var(--text-primary)]">
                              Div +{(inst.dividendYieldPerCycle * 100).toFixed(1)}%/10s
                            </span>
                          </div>
                          <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                            {inst.name}
                          </h3>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-mono-num text-lg font-bold text-[var(--text-primary)]">
                            <NumberDisplay value={price} inspectable />
                          </p>
                          <p
                            className={`font-mono-num text-xs flex items-center justify-end gap-1 ${
                              deltaPct >= 0
                                ? 'text-[var(--status-positive)]'
                                : 'text-[var(--status-negative)]'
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

                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {inst.description}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[var(--border-subtle)] text-xs">
                      <div>
                        <p className="text-[var(--text-secondary)]">Held Shares</p>
                        <p
                          data-testid={`investment-units-${inst.id}`}
                          className="font-mono-num text-[var(--text-primary)] font-semibold mt-0.5"
                        >
                          {units.toLocaleString('en-US')}
                        </p>
                      </div>
                      <div>
                        <p className="text-[var(--text-secondary)]">Position Value</p>
                        <p className="font-mono-num text-[var(--text-primary)] font-semibold mt-0.5">
                          <NumberDisplay value={positionValue} inspectable />
                        </p>
                      </div>
                      <div>
                        <p className="text-[var(--text-secondary)]">Unrealized P&amp;L</p>
                        <p
                          className={`font-mono-num font-semibold mt-0.5 ${
                            unrealized > 0
                              ? 'text-[var(--status-positive)]'
                              : unrealized < 0
                                ? 'text-[var(--status-negative)]'
                                : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {unrealized >= 0 ? '+' : ''}
                          {formatCurrency(unrealized)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-3 gap-2">
                        {[1, 10, 50].map((qty) => {
                          const cost = price * qty;
                          const canBuy = state.cash + 1e-6 >= cost;
                          return (
                            <HoldToBuyButton
                              key={qty}
                              data-testid={`investment-buy-${inst.id}-${qty}`}
                              disabled={!canBuy}
                              onPurchase={() => onBuyInvestment(inst.id, qty)}
                              className="min-h-[38px] py-2 px-2.5 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] disabled:bg-[var(--surface-card)] disabled:text-[var(--text-secondary)]/60 disabled:border disabled:border-[var(--border-subtle)] text-[#080F20] text-xs font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                            >
                              Buy {qty}
                            </HoldToBuyButton>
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
                            className="min-h-[38px] py-2 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--accent-blue)] disabled:opacity-45 text-[var(--text-primary)] text-xs font-semibold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            Sell {qty}
                          </button>
                        ))}
                        <button
                          type="button"
                          data-testid={`investment-sell-all-${inst.id}`}
                          disabled={units <= 0}
                          onClick={() => units > 0 && onSellInvestment(inst.id, units)}
                          className="min-h-[38px] py-2 px-2.5 rounded-lg border border-[#F16B75]/35 bg-[#F16B75]/10 hover:bg-[#F16B75]/20 disabled:opacity-45 text-[#F68D95] text-xs font-semibold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          Sell All
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </SectionCard>
        </div>
      )}

      {/* LEDGER TAB */}
      {subTab === 'ledger' && (
        <SectionCard
          title="Transaction Ledger"
          description={`Audited record of the latest ${state.finance.transactions.length} financial events`}
          action={
            <div className="flex items-center gap-2 font-mono-num text-xs">
              <span className="text-[var(--status-positive)]">
                In +{formatCurrency(ledgerSummary.inflows)}
              </span>
              <span className="text-[var(--border-subtle)]" aria-hidden="true">
                |
              </span>
              <span className="text-[var(--status-negative)]">
                Out -{formatCurrency(ledgerSummary.outflows)}
              </span>
            </div>
          }
          contentClassName="space-y-4"
        >
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-x-auto max-w-full">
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
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  ledgerFilter === f.id
                    ? 'bg-[var(--accent-blue)] text-[#080F20] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredTransactions.length === 0 ? (
            <EmptyState
              icon={<Receipt className="w-5 h-5" />}
              title="No transactions recorded in this category yet"
              description="Purchase a business, transfer treasury funds, originate a loan, or trade market shares to populate the ledger."
            />
          ) : (
            <div className="overflow-x-auto -mx-2 px-2">
              <table data-testid="finance-ledger-table" className="w-full min-w-[520px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <th className="py-2 pr-3 font-medium">Time</th>
                    <th className="py-2 px-2 font-medium">Category</th>
                    <th className="py-2 px-2 font-medium">Description</th>
                    <th className="py-2 pl-2 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/60">
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[var(--surface-elevated)]/40 transition-colors">
                      <td className="py-2.5 pr-3 font-mono-num text-[var(--text-secondary)] whitespace-nowrap">
                        {formatTimeStamp(tx.timestamp)}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <StatusBadge label={formatCategoryLabel(tx.category)} tone="neutral" />
                      </td>
                      <td className="py-2.5 px-2 text-[var(--text-primary)]">{tx.description}</td>
                      <td
                        className={`py-2.5 pl-2 text-right font-mono-num font-semibold whitespace-nowrap ${
                          tx.amount > 0
                            ? 'text-[var(--status-positive)]'
                            : tx.amount < 0
                              ? 'text-[var(--status-negative)]'
                              : 'text-[var(--text-secondary)]'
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
        </SectionCard>
      )}
    </div>
  );
}
