import { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Check,
  DollarSign,
  Expand,
  Power,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  MAX_BUSINESS_EXPANSION,
  MAX_BUSINESS_LEVEL,
  MAX_BUSINESS_STAFF,
  getBusinessById,
} from '../game/catalog';
import {
  calculateBusinessExpansionCost,
  calculateBusinessLevelCost,
  calculateSellRefund,
  calculateStaffAssignCost,
  formatCurrency,
  formatRate,
  getBusinessFinancialReport,
} from '../game/formulas';
import type { GameState } from '../types/game';
import { BusinessIcon, getIndustryVisualStyle } from './BusinessIcon';

interface BusinessDetailModalProps {
  businessId: string;
  state: GameState;
  onClose: () => void;
  onLevelUp: (businessId: string) => void;
  onExpand: (businessId: string) => void;
  onAssignStaff: (businessId: string, delta: 1 | -1) => void;
  onBuyPathUpgrade: (businessId: string, upgradeId: string) => void;
  onToggleShutdown: (businessId: string) => void;
  onSellUnits: (businessId: string, quantity: number) => void;
}

export function BusinessDetailModal({
  businessId,
  state,
  onClose,
  onLevelUp,
  onExpand,
  onAssignStaff,
  onBuyPathUpgrade,
  onToggleShutdown,
  onSellUnits,
}: BusinessDetailModalProps) {
  const [section, setSection] = useState<'operations' | 'report' | 'lifecycle'>('operations');
  const [confirmSellAll, setConfirmSellAll] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const business = getBusinessById(businessId);
  const pState = state.businesses[businessId];
  if (!business || !pState) return null;
  const iconStyle = getIndustryVisualStyle(business.industryId);

  const report = getBusinessFinancialReport(business, state);
  const levelCost = calculateBusinessLevelCost(business, pState.level);
  const expandCost = calculateBusinessExpansionCost(business, pState.expansionLevel);
  const staffCost = calculateStaffAssignCost(business, pState.assignedStaff);
  const sell1Refund = calculateSellRefund(
    business.baseCost,
    business.costGrowthRate,
    pState.owned,
    1
  );

  const canLevelUp =
    pState.owned > 0 &&
    pState.level < MAX_BUSINESS_LEVEL &&
    state.cash + 1e-6 >= levelCost;
  const canExpand =
    pState.owned > 0 &&
    pState.expansionLevel < MAX_BUSINESS_EXPANSION &&
    state.cash + 1e-6 >= expandCost;
  const canAddStaff =
    pState.owned > 0 &&
    pState.assignedStaff < MAX_BUSINESS_STAFF &&
    state.cash + 1e-6 >= staffCost;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="business-manage-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-700 bg-[#0F192D] p-5 sm:p-6 space-y-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${iconStyle.frameClass} ${iconStyle.iconClass}`}
            >
              <BusinessIcon iconKey={business.iconKey} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="business-manage-title"
                className="font-display text-xl font-bold text-white truncate"
              >
                {business.name}
              </h2>
              <p className="text-xs text-slate-400">
                {business.industry} · {business.role} · Owned {pState.owned} · Level {pState.level} · Reputation {pState.reputation}/100
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close management panel"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Business management sections"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0A1222] border border-slate-800"
        >
          {(
            [
              { id: 'operations', label: 'Operations & Upgrades' },
              { id: 'report', label: 'Financial Report' },
              { id: 'lifecycle', label: 'Shutdown & Sale' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={section === t.id}
              onClick={() => setSection(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                section === t.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Operations Tab */}
        {section === 'operations' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Level Up */}
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1 text-white font-semibold">
                      <ArrowUpCircle className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      Level {pState.level} / {MAX_BUSINESS_LEVEL}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    +15% gross revenue & +2 reputation per level.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canLevelUp}
                  onClick={() => onLevelUp(business.id)}
                  data-testid="manage-level-up"
                  className={`w-full py-2 px-3 rounded-lg text-xs font-semibold font-mono-num transition-colors whitespace-nowrap ${
                    canLevelUp
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {pState.level >= MAX_BUSINESS_LEVEL
                    ? 'Max Level'
                    : `Upgrade · ${formatCurrency(levelCost)}`}
                </button>
              </div>

              {/* Expansion */}
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1 text-white font-semibold">
                      <Expand className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                      Expansion {pState.expansionLevel} / {MAX_BUSINESS_EXPANSION}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    +25% gross revenue, +10% cost & +4 reputation.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canExpand}
                  onClick={() => onExpand(business.id)}
                  data-testid="manage-expand"
                  className={`w-full py-2 px-3 rounded-lg text-xs font-semibold font-mono-num transition-colors whitespace-nowrap ${
                    canExpand
                      ? 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {pState.expansionLevel >= MAX_BUSINESS_EXPANSION
                    ? 'Max Expansion'
                    : `Expand · ${formatCurrency(expandCost)}`}
                </button>
              </div>

              {/* Staff Assignment */}
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1 text-white font-semibold">
                      <Users className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                      Staff {pState.assignedStaff} / {MAX_BUSINESS_STAFF}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    +8% gross revenue & +4% operating cost per staff.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pState.assignedStaff <= 0}
                    onClick={() => onAssignStaff(business.id, -1)}
                    aria-label="Remove 1 staff"
                    className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
                      pState.assignedStaff > 0
                        ? 'bg-slate-800 hover:bg-slate-700 text-white cursor-pointer'
                        : 'bg-slate-900 text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    -1
                  </button>
                  <button
                    type="button"
                    disabled={!canAddStaff}
                    onClick={() => onAssignStaff(business.id, 1)}
                    data-testid="manage-add-staff"
                    className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-semibold font-mono-num transition-colors whitespace-nowrap ${
                      canAddStaff
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {pState.assignedStaff >= MAX_BUSINESS_STAFF
                      ? 'Full'
                      : `+1 · ${formatCurrency(staffCost)}`}
                  </button>
                </div>
              </div>
            </div>

            {/* Upgrade Path */}
            <div className="space-y-2.5 pt-2 border-t border-slate-800">
              <h3 className="text-sm font-semibold text-white">Business Upgrade Path</h3>
              <div className="space-y-2">
                {business.upgradePath.map((upg) => {
                  const purchased = Boolean(pState.upgrades[upg.id]);
                  const cost = Math.round(business.baseCost * upg.costMultiplier * 100) / 100;
                  const canBuy = !purchased && pState.owned > 0 && state.cash + 1e-6 >= cost;

                  return (
                    <div
                      key={upg.id}
                      className="rounded-lg border border-slate-800 bg-[#0A1222] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-white">{upg.name}</p>
                        <p className="text-xs text-slate-400">{upg.description}</p>
                      </div>
                      {purchased ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 whitespace-nowrap">
                          <Check className="w-4 h-4" aria-hidden="true" />
                          Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canBuy}
                          onClick={() => onBuyPathUpgrade(business.id, upg.id)}
                          data-testid={`path-upgrade-${upg.id}`}
                          className={`px-3.5 py-2 rounded-lg text-xs font-semibold font-mono-num whitespace-nowrap shrink-0 ${
                            canBuy
                              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          Buy · {formatCurrency(cost)}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Financial Report Tab */}
        {section === 'report' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4">
                <p className="text-xs text-slate-400">Gross Revenue</p>
                <p className="font-mono-num text-base font-bold text-white mt-1">
                  {formatRate(report.grossRevenuePerSec)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4">
                <p className="text-xs text-slate-400">Operating Expenses</p>
                <p className="font-mono-num text-base font-bold text-rose-400 mt-1">
                  -{formatRate(report.operatingCostPerSec)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4">
                <p className="text-xs text-slate-400">Net Profit</p>
                <p className="font-mono-num text-base font-bold text-emerald-400 mt-1">
                  {formatRate(report.netProfitPerSec)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4">
                <p className="text-xs text-slate-400">Hourly ROI</p>
                <p className="font-mono-num text-base font-semibold text-blue-400 mt-1 flex items-center gap-1">
                  <TrendingUp className="w-4 h-4" aria-hidden="true" />
                  {report.roiPerHourPct.toFixed(1)}% / hr
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4">
                <p className="text-xs text-slate-400">Capital Invested</p>
                <p className="font-mono-num text-base font-semibold text-slate-200 mt-1">
                  {formatCurrency(report.totalInvested)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4">
                <p className="text-xs text-slate-400">Liquidation Value (60%)</p>
                <p className="font-mono-num text-base font-semibold text-amber-400 mt-1">
                  {formatCurrency(report.estimatedSaleValue)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Lifecycle Tab (Shutdown & Sale) */}
        {section === 'lifecycle' && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-white">
                  Operational Status: {pState.isShutdown ? 'Shut Down (Paused)' : 'Active'}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Shutting down halts both gross revenue and operating expenses while keeping your units and upgrades intact.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleShutdown(business.id)}
                data-testid="manage-toggle-shutdown"
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                  pState.isShutdown
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700'
                }`}
              >
                <Power className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{pState.isShutdown ? 'Reopen Business' : 'Shut Down'}</span>
              </button>
            </div>

            <div className="rounded-lg border border-rose-500/30 bg-[#0A1222] p-4 space-y-3">
              <div>
                <p className="text-sm font-semibold text-white">Sell Business Units</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Liquidate units at 60% of current replacement value.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={pState.owned < 1}
                  onClick={() => onSellUnits(business.id, 1)}
                  data-testid="manage-sell-1"
                  className={`px-4 py-2 rounded-lg text-xs font-semibold font-mono-num inline-flex items-center gap-1.5 ${
                    pState.owned >= 1
                      ? 'bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/40 cursor-pointer'
                      : 'bg-slate-900 text-slate-600 cursor-not-allowed'
                  }`}
                >
                  <DollarSign className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sell 1 (+{formatCurrency(sell1Refund)})</span>
                </button>

                {!confirmSellAll ? (
                  <button
                    type="button"
                    disabled={pState.owned < 1}
                    onClick={() => setConfirmSellAll(true)}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold font-mono-num ${
                      pState.owned >= 1
                        ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer'
                        : 'bg-slate-900 text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    Liquidate All ({pState.owned}) · +{formatCurrency(report.estimatedSaleValue)}
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSellUnits(business.id, pState.owned);
                        setConfirmSellAll(false);
                        onClose();
                      }}
                      className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Confirm Liquidate All
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmSellAll(false)}
                      className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
