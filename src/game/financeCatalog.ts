import type {
  InvestmentDefinition,
  LoanOffer,
  MacroPhase,
} from '../types/game';

export const SMALL_BUSINESS_TAX_FREE_PROFIT_PER_SEC = 50;
export const CORPORATE_TAX_RATE = 0.1; // 10% on net profit above $50/s exemption
export const BANK_YIELD_PER_MIN = 0.0025; // +0.25% in-game interest per minute
export const ECONOMY_STEP_SECONDS = 10;
export const HISTORY_STEP_SECONDS = 5;
export const MAX_TRANSACTION_HISTORY = 150;
export const MAX_FINANCIAL_SNAPSHOTS = 180;
export const MAX_ACTIVE_LOANS = 3;

export const LOAN_OFFERS: readonly LoanOffer[] = [
  {
    id: 'loan_working_capital',
    name: 'Working Capital Line',
    description: 'Short-term liquidity to expand early operations and cover cash flow gaps.',
    minPrincipal: 500,
    maxPrincipal: 25_000,
    interestRate: 0.06,
    installments: 10,
    intervalSeconds: 15,
  },
  {
    id: 'loan_commercial_growth',
    name: 'Commercial Expansion Loan',
    description: 'Mid-sized corporate credit facility for scaling regional units and upgrades.',
    minPrincipal: 10_000,
    maxPrincipal: 500_000,
    interestRate: 0.09,
    installments: 15,
    intervalSeconds: 15,
  },
  {
    id: 'loan_institutional_bond',
    name: 'Institutional Bond Facility',
    description: 'Large-scale capital underwriting for enterprise and flagship acquisitions.',
    minPrincipal: 250_000,
    maxPrincipal: 25_000_000,
    interestRate: 0.12,
    installments: 20,
    intervalSeconds: 15,
  },
] as const;

export const INVESTMENT_INSTRUMENTS: readonly InvestmentDefinition[] = [
  {
    id: 'treasury_notes',
    name: 'Sovereign Treasury Notes',
    ticker: 'USTN',
    category: 'Fixed Income',
    risk: 'Low',
    description: 'Capital-preserving treasury paper with reliable periodic coupon payouts.',
    basePrice: 100,
    volatility: 0.015,
    dividendYieldPerCycle: 0.006,
  },
  {
    id: 'bluechip_index',
    name: 'Global Equities Index',
    ticker: 'GEX',
    category: 'Equities',
    risk: 'Medium',
    description: 'Diversified large-cap index tracking broad corporate earnings and dividends.',
    basePrice: 250,
    volatility: 0.045,
    dividendYieldPerCycle: 0.009,
  },
  {
    id: 'real_estate_reit',
    name: 'Commercial Property REIT',
    ticker: 'CPRE',
    category: 'Real Assets',
    risk: 'Medium',
    description: 'Income-focused property trust distributing rental cash flows each cycle.',
    basePrice: 180,
    volatility: 0.035,
    dividendYieldPerCycle: 0.012,
  },
  {
    id: 'tech_growth_fund',
    name: 'Frontier Tech Venture Fund',
    ticker: 'FTVF',
    category: 'Venture',
    risk: 'High',
    description: 'High-beta technology portfolio with larger price swings and higher upside.',
    basePrice: 400,
    volatility: 0.085,
    dividendYieldPerCycle: 0.004,
  },
] as const;

export interface MacroPhaseConfig {
  phase: MacroPhase;
  durationSeconds: number;
  demandMultiplier: number;
  inflationMultiplier: number;
  marketDrift: number;
  summary: string;
}

export const MACRO_PHASES: readonly MacroPhaseConfig[] = [
  {
    phase: 'Recovery',
    durationSeconds: 60,
    demandMultiplier: 1.0,
    inflationMultiplier: 1.0,
    marketDrift: 0.006,
    summary: 'Balanced baseline demand and stable operating prices.',
  },
  {
    phase: 'Expansion',
    durationSeconds: 60,
    demandMultiplier: 1.1,
    inflationMultiplier: 1.02,
    marketDrift: 0.012,
    summary: 'Rising consumer spending (+10% demand) with mild cost pressure (+2% costs).',
  },
  {
    phase: 'Boom',
    durationSeconds: 60,
    demandMultiplier: 1.25,
    inflationMultiplier: 1.06,
    marketDrift: 0.02,
    summary: 'Peak economic growth (+25% demand), elevated inflation (+6% costs).',
  },
  {
    phase: 'Cooling',
    durationSeconds: 60,
    demandMultiplier: 1.02,
    inflationMultiplier: 1.04,
    marketDrift: -0.002,
    summary: 'Moderating revenue demand (+2%) while input costs ease.',
  },
  {
    phase: 'Recession',
    durationSeconds: 60,
    demandMultiplier: 0.85,
    inflationMultiplier: 1.01,
    marketDrift: -0.014,
    summary: 'Contracted demand (-15% revenue); defensive assets and liquidity outperform.',
  },
] as const;

export function getMacroPhaseConfig(phase: MacroPhase): MacroPhaseConfig {
  return MACRO_PHASES.find((m) => m.phase === phase) ?? MACRO_PHASES[0];
}

export function getLoanOfferById(id: string): LoanOffer | undefined {
  return LOAN_OFFERS.find((l) => l.id === id);
}

export function getInvestmentById(id: string): InvestmentDefinition | undefined {
  return INVESTMENT_INSTRUMENTS.find((i) => i.id === id);
}
