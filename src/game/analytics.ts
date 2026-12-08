import { ALL_BUSINESSES, INDUSTRIES } from './catalog';
import {
  calculateBusinessIncomePerSec,
  calculateHRModifiers,
  calculateNetCashFlowPerSec,
  calculateTotalAssets,
  calculateTotalGrossRevenuePerSec,
  calculateTotalOperatingCostPerSec,
  calculateTotalTaxPerSec,
} from './formulas';
import type { FinancialSnapshot, GameState, IndustryId } from '../types/game';

export interface IndustryRevenueSlice {
  industryId: IndustryId;
  industryName: string;
  color: string;
  incomePerSec: number;
  sharePct: number;
  ownedUnits: number;
  activeBusinesses: number;
}

export interface CashFlowWaterfallItem {
  id: 'gross' | 'operating' | 'payroll' | 'taxes' | 'net';
  label: string;
  amountPerSec: number;
  kind: 'inflow' | 'outflow' | 'net';
  color: string;
  pctOfGross: number;
}

export interface PortfolioEfficiencySummary {
  grossMarginPct: number;
  netMarginPct: number;
  annualizedReturnOnAssetsPct: number;
  activeIndustriesCount: number;
  totalIndustriesCount: number;
}

const INDUSTRY_CHART_COLORS: Record<IndustryId, string> = {
  food_hospitality: '#F59E0B',
  real_estate: '#60A5FA',
  technology: '#38BDF8',
  manufacturing: '#FB923C',
  transportation: '#A78BFA',
  finance: '#10B981',
  entertainment: '#F472B6',
  retail: '#2DD4BF',
  healthcare: '#F87171',
  energy: '#FACC15',
};

export function getIndustryChartColor(industryId: IndustryId): string {
  return INDUSTRY_CHART_COLORS[industryId] ?? '#60A5FA';
}

export function calculateIndustryBreakdown(state: GameState): IndustryRevenueSlice[] {
  const buckets = new Map<
    IndustryId,
    {
      industryName: string;
      incomePerSec: number;
      ownedUnits: number;
      activeBusinesses: number;
    }
  >();

  for (const ind of INDUSTRIES) {
    buckets.set(ind.id, {
      industryName: ind.name,
      incomePerSec: 0,
      ownedUnits: 0,
      activeBusinesses: 0,
    });
  }

  let totalIncome = 0;

  for (const biz of ALL_BUSINESSES) {
    const owned = state.businesses[biz.id]?.owned ?? 0;
    if (owned <= 0) continue;

    const bucket = buckets.get(biz.industryId);
    if (!bucket) continue;

    const bizIncome = calculateBusinessIncomePerSec(biz, state);
    bucket.incomePerSec += bizIncome;
    bucket.ownedUnits += owned;
    bucket.activeBusinesses += 1;
    totalIncome += Math.max(0, bizIncome);
  }

  const slices: IndustryRevenueSlice[] = [];
  for (const [industryId, bucket] of buckets.entries()) {
    if (bucket.ownedUnits <= 0 && bucket.incomePerSec <= 0) continue;
    const positiveBucketIncome = Math.max(0, bucket.incomePerSec);
    slices.push({
      industryId,
      industryName: bucket.industryName,
      color: getIndustryChartColor(industryId),
      incomePerSec: bucket.incomePerSec,
      sharePct: totalIncome > 0 ? (positiveBucketIncome / totalIncome) * 100 : 0,
      ownedUnits: bucket.ownedUnits,
      activeBusinesses: bucket.activeBusinesses,
    });
  }

  slices.sort((a, b) => b.incomePerSec - a.incomePerSec || b.ownedUnits - a.ownedUnits);
  return slices;
}

export function calculateCashFlowWaterfall(state: GameState): CashFlowWaterfallItem[] {
  const gross = calculateTotalGrossRevenuePerSec(state);
  const operating = calculateTotalOperatingCostPerSec(state);
  const payroll = calculateHRModifiers(state).payrollPerSec;
  const taxes = calculateTotalTaxPerSec(state);
  const net = calculateNetCashFlowPerSec(state);

  const basis = Math.max(gross, Math.abs(net), operating + payroll + taxes, 1);

  return [
    {
      id: 'gross',
      label: 'Gross Revenue',
      amountPerSec: gross,
      kind: 'inflow',
      color: '#38BDF8',
      pctOfGross: gross > 0 ? (gross / basis) * 100 : 0,
    },
    {
      id: 'operating',
      label: 'Operating Costs',
      amountPerSec: -operating,
      kind: 'outflow',
      color: '#F43F5E',
      pctOfGross: operating > 0 ? (operating / basis) * 100 : 0,
    },
    {
      id: 'payroll',
      label: 'HR Payroll',
      amountPerSec: -payroll,
      kind: 'outflow',
      color: '#FB923C',
      pctOfGross: payroll > 0 ? (payroll / basis) * 100 : 0,
    },
    {
      id: 'taxes',
      label: 'Corporate Taxes',
      amountPerSec: -taxes,
      kind: 'outflow',
      color: '#F59E0B',
      pctOfGross: taxes > 0 ? (taxes / basis) * 100 : 0,
    },
    {
      id: 'net',
      label: 'Net Cash Flow',
      amountPerSec: net,
      kind: 'net',
      color: net >= 0 ? '#10B981' : '#EF4444',
      pctOfGross: Math.abs(net) > 0 ? (Math.abs(net) / basis) * 100 : 0,
    },
  ];
}

export function calculatePortfolioEfficiencySummary(
  state: GameState
): PortfolioEfficiencySummary {
  const gross = calculateTotalGrossRevenuePerSec(state);
  const operating = calculateTotalOperatingCostPerSec(state);
  const net = calculateNetCashFlowPerSec(state);
  const assets = calculateTotalAssets(state);

  const grossMarginPct = gross > 0 ? ((gross - operating) / gross) * 100 : 0;
  const netMarginPct = gross > 0 ? (net / gross) * 100 : 0;
  const effectiveAssets = Math.max(1, assets);
  const annualizedReturnOnAssetsPct =
    assets > 0 ? ((net * 3600) / effectiveAssets) * 100 : 0;

  const activeIndustrySet = new Set<IndustryId>();
  for (const biz of ALL_BUSINESSES) {
    if ((state.businesses[biz.id]?.owned ?? 0) > 0) {
      activeIndustrySet.add(biz.industryId);
    }
  }

  return {
    grossMarginPct,
    netMarginPct,
    annualizedReturnOnAssetsPct,
    activeIndustriesCount: activeIndustrySet.size,
    totalIndustriesCount: INDUSTRIES.length,
  };
}

export interface HistoryChartPoint {
  x: number;
  yNetWorth: number;
  yNetFlow: number;
  netWorth: number;
  netProfitPerSec: number;
  timestamp: number;
}

export interface HistoryChartSeries {
  points: HistoryChartPoint[];
  netWorthPolyline: string;
  netWorthArea: string;
  netFlowPolyline: string;
  startNetWorth: number;
  latestNetWorth: number;
  peakNetWorth: number;
  netWorthDelta: number;
  latestNetFlow: number;
  peakNetFlow: number;
}

export function buildHistoryChartSeries(
  history: readonly FinancialSnapshot[],
  width: number = 640,
  height: number = 180
): HistoryChartSeries {
  const safeHistory = history.length > 0 ? history : [];
  if (safeHistory.length === 0) {
    return {
      points: [],
      netWorthPolyline: '',
      netWorthArea: '',
      netFlowPolyline: '',
      startNetWorth: 0,
      latestNetWorth: 0,
      peakNetWorth: 0,
      netWorthDelta: 0,
      latestNetFlow: 0,
      peakNetFlow: 0,
    };
  }

  const samples =
    safeHistory.length === 1 ? [safeHistory[0], safeHistory[0]] : safeHistory;

  const minWorth = Math.min(...samples.map((s) => s.netWorth), 0);
  const maxWorth = Math.max(...samples.map((s) => s.netWorth), minWorth + 1);
  const minFlow = Math.min(...samples.map((s) => s.netProfitPerSec), 0);
  const maxFlow = Math.max(...samples.map((s) => s.netProfitPerSec), minFlow + 1);

  const padX = 8;
  const padY = 14;
  const usableW = Math.max(10, width - padX * 2);
  const usableH = Math.max(10, height - padY * 2);

  const points: HistoryChartPoint[] = samples.map((snap, idx) => {
    const ratioX = samples.length > 1 ? idx / (samples.length - 1) : 0;
    const x = Math.round((padX + ratioX * usableW) * 100) / 100;
    const worthNorm = (snap.netWorth - minWorth) / Math.max(1e-6, maxWorth - minWorth);
    const flowNorm = (snap.netProfitPerSec - minFlow) / Math.max(1e-6, maxFlow - minFlow);
    const yNetWorth = Math.round((height - padY - worthNorm * usableH) * 100) / 100;
    const yNetFlow = Math.round((height - padY - flowNorm * usableH) * 100) / 100;
    return {
      x,
      yNetWorth,
      yNetFlow,
      netWorth: snap.netWorth,
      netProfitPerSec: snap.netProfitPerSec,
      timestamp: snap.timestamp,
    };
  });

  const netWorthPolyline = points.map((p) => `${p.x},${p.yNetWorth}`).join(' ');
  const netFlowPolyline = points.map((p) => `${p.x},${p.yNetFlow}`).join(' ');
  const first = points[0];
  const last = points[points.length - 1];
  const bottomY = height - padY;
  const netWorthArea = `${first.x},${bottomY} ${netWorthPolyline} ${last.x},${bottomY}`;

  const startNetWorth = safeHistory[0].netWorth;
  const latestNetWorth = safeHistory[safeHistory.length - 1].netWorth;
  const peakNetWorth = Math.max(...safeHistory.map((s) => s.netWorth));
  const latestNetFlow = safeHistory[safeHistory.length - 1].netProfitPerSec;
  const peakNetFlow = Math.max(...safeHistory.map((s) => s.netProfitPerSec));

  return {
    points,
    netWorthPolyline,
    netWorthArea,
    netFlowPolyline,
    startNetWorth,
    latestNetWorth,
    peakNetWorth,
    netWorthDelta: Math.round((latestNetWorth - startNetWorth) * 100) / 100,
    latestNetFlow,
    peakNetFlow,
  };
}

export interface BusinessIncomeDistributionEntry {
  businessId: string;
  name: string;
  shortName: string;
  industryId: IndustryId;
  industryName: string;
  owned: number;
  level: number;
  isShutdown: boolean;
  incomePerSec: number;
  sharePct: number;
  color: string;
  fill: string;
}

export interface BusinessIncomeDistributionSummary {
  entries: BusinessIncomeDistributionEntry[];
  donutEntries: BusinessIncomeDistributionEntry[];
  totalIncomePerSec: number;
  ownedBusinessCount: number;
  totalUnits: number;
}

const BUSINESS_DISTRIBUTION_COLORS = [
  '#19C995',
  '#38A9F4',
  '#D6AD55',
  '#A78BFA',
  '#2DD4BF',
  '#FB923C',
  '#F472B6',
  '#60A5FA',
  '#FACC15',
  '#34D399',
  '#818CF8',
  '#F87171',
] as const;

export function calculateBusinessIncomeDistribution(
  state: GameState
): BusinessIncomeDistributionSummary {
  const rawRows: {
    businessId: string;
    name: string;
    shortName: string;
    industryId: IndustryId;
    industryName: string;
    owned: number;
    level: number;
    isShutdown: boolean;
    incomePerSec: number;
  }[] = [];

  let totalIncomePerSec = 0;
  let totalUnits = 0;

  for (const biz of ALL_BUSINESSES) {
    const pState = state.businesses[biz.id];
    const owned = pState?.owned ?? 0;
    if (owned <= 0) continue;

    const income = calculateBusinessIncomePerSec(biz, state);
    totalIncomePerSec += Math.max(0, income);
    totalUnits += owned;

    rawRows.push({
      businessId: biz.id,
      name: biz.name,
      shortName: biz.name.length > 22 ? `${biz.name.slice(0, 20)}…` : biz.name,
      industryId: biz.industryId,
      industryName: biz.industry,
      owned,
      level: pState?.level ?? 1,
      isShutdown: Boolean(pState?.isShutdown),
      incomePerSec: income,
    });
  }

  rawRows.sort(
    (a, b) =>
      b.incomePerSec - a.incomePerSec ||
      b.owned - a.owned ||
      a.name.localeCompare(b.name)
  );

  const entries: BusinessIncomeDistributionEntry[] = rawRows.map((row, idx) => {
    const color = BUSINESS_DISTRIBUTION_COLORS[idx % BUSINESS_DISTRIBUTION_COLORS.length];
    return {
      ...row,
      sharePct:
        totalIncomePerSec > 0
          ? (Math.max(0, row.incomePerSec) / totalIncomePerSec) * 100
          : 0,
      color,
      fill: color,
    };
  });

  const positiveEntries = entries.filter((e) => e.incomePerSec > 0);
  let donutEntries: BusinessIncomeDistributionEntry[];
  if (positiveEntries.length <= 10) {
    donutEntries = positiveEntries;
  } else {
    const head = positiveEntries.slice(0, 9);
    const tail = positiveEntries.slice(9);
    const tailIncome = tail.reduce((sum, e) => sum + e.incomePerSec, 0);
    const tailUnits = tail.reduce((sum, e) => sum + e.owned, 0);
    donutEntries = [
      ...head,
      {
        businessId: '__other__',
        name: `Other (${tail.length} businesses)`,
        shortName: `Other (${tail.length})`,
        industryId: tail[0].industryId,
        industryName: 'Multiple Industries',
        owned: tailUnits,
        level: 1,
        isShutdown: false,
        incomePerSec: tailIncome,
        sharePct: totalIncomePerSec > 0 ? (tailIncome / totalIncomePerSec) * 100 : 0,
        color: '#64748B',
        fill: '#64748B',
      },
    ];
  }

  return {
    entries,
    donutEntries,
    totalIncomePerSec,
    ownedBusinessCount: entries.length,
    totalUnits,
  };
}

