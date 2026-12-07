import { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Check,
  DollarSign,
  Expand,
  Power,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  MAX_BUSINESS_EXPANSION,
  MAX_BUSINESS_LEVEL,
  MAX_BUSINESS_STAFF,
  getBusinessById,
  getManagerForBusiness,
} from '../game/catalog';
import {
  calculateBusinessExpansionCost,
  calculateBusinessLevelCost,
  calculateSellRefund,
  calculateStaffAssignCost,
  formatCurrency,
  getBusinessFinancialReport,
} from '../game/formulas';
import type { GameState } from '../types/game';
import { BusinessIcon, getIndustryVisualStyle } from './BusinessIcon';
import { HoldToBuyButton, NumberDisplay, StatusBadge } from './ui';

interface BusinessDetailModalProps {
  businessId: string;
  state: GameState;
  onClose: () => void;
  onLevelUp: (businessId: string) => boolean | void;
  onExpand: (businessId: string) => boolean | void;
  onAssignStaff: (businessId: string, delta: 1 | -1) => boolean | void;
  onBuyPathUpgrade: (businessId: string, upgradeId: string) => boolean | void;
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
  const manager = getManagerForBusiness(business.id);
  const managerHired = manager ? Boolean(state.managers[manager.id]) : false;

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
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040914]/80 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5 sm:p-6 space-y-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${iconStyle.frameClass} ${iconStyle.iconClass}`}
            >
              <BusinessIcon iconKey={business.iconKey} className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="business-manage-title"
                  className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)] truncate"
                >
                  {business.name}
                </h2>
                {pState.isShutdown ? (
                  <StatusBadge label="Shut Down" tone="warning" />
                ) : (
                  <StatusBadge label="Active" tone="positive" />
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {business.industry} · {business.role} · Owned {pState.owned.toLocaleString('en-US')} · Level{' '}
                {pState.level} · Rep {pState.reputation}/100
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close management panel"
            className="min-w-[40px] min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Unit Overview Summary Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3.5">
          <div>
            <p className="text-[11px] text-[var(--text-secondary)]">Net Cash Flow</p>
            <p
              className={`font-mono-num text-sm font-bold mt-0.5 ${
                report.netProfitPerSec >= 0
                  ? 'text-[var(--status-positive)]'
                  : 'text-[var(--status-negative)]'
              }`}
            >
              <NumberDisplay value={report.netProfitPerSec} kind="rate" inspectable />
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[var(--text-secondary)]">Gross Revenue</p>
            <p className="font-mono-num text-sm font-semibold text-[var(--text-primary)] mt-0.5">
              <NumberDisplay value={report.grossRevenuePerSec} kind="rate" inspectable />
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[var(--text-secondary)]">Operating Costs</p>
            <p className="font-mono-num text-sm font-semibold text-[var(--status-negative)] mt-0.5">
              -<NumberDisplay value={report.operatingCostPerSec} kind="rate" />
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[var(--text-secondary)]">Unit Manager</p>
            <p className="text-xs font-medium text-[var(--text-primary)] mt-1 flex items-center gap-1 truncate">
              {manager ? (
                <>
                  {managerHired && (
                    <UserCheck className="w-3.5 h-3.5 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
                  )}
                  <span className={managerHired ? 'text-[var(--accent-gold)] truncate' : 'text-[var(--text-secondary)] truncate'}>
                    {managerHired ? manager.name : `${manager.name} (Unhired)`}
                  </span>
                </>
              ) : (
                <span className="text-[var(--text-secondary)]">Division Operated</span>
              )}
            </p>
          </div>
        </div>

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Business management sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)]"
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
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                section === t.id
                  ? 'bg-[var(--accent-blue)] text-[#041322]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 flex flex-col justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-primary)] font-semibold">
                    <ArrowUpCircle className="w-4 h-4 text-[var(--accent-emerald)]" aria-hidden="true" />
                    <span>
                      Level {pState.level} / {MAX_BUSINESS_LEVEL}
                    </span>
                  </span>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    +15% gross revenue & +2 reputation per level.
                  </p>
                </div>
                <HoldToBuyButton
                  disabled={!canLevelUp}
                  onPurchase={() => onLevelUp(business.id)}
                  indicatorTone="emerald"
                  data-testid="manage-level-up"
                  className={`w-full min-h-[40px] py-2 px-3 rounded-lg text-xs font-semibold font-mono-num transition-colors whitespace-nowrap ${
                    canLevelUp
                      ? 'bg-[var(--accent-emerald)] hover:brightness-105 text-[#05121B] cursor-pointer'
                      : 'bg-[var(--surface-card)] text-[var(--text-secondary)]/60 border border-[var(--border-subtle)] cursor-not-allowed'
                  }`}
                >
                  {pState.level >= MAX_BUSINESS_LEVEL
                    ? 'Max Level'
                    : `Upgrade · ${formatCurrency(levelCost)}`}
                </HoldToBuyButton>
              </div>

              {/* Expansion */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 flex flex-col justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-primary)] font-semibold">
                    <Expand className="w-4 h-4 text-[var(--accent-blue)]" aria-hidden="true" />
                    <span>
                      Expansion {pState.expansionLevel} / {MAX_BUSINESS_EXPANSION}
                    </span>
                  </span>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    +25% gross revenue, +10% cost & +4 reputation.
                  </p>
                </div>
                <HoldToBuyButton
                  disabled={!canExpand}
                  onPurchase={() => onExpand(business.id)}
                  indicatorTone="blue"
                  data-testid="manage-expand"
                  className={`w-full min-h-[40px] py-2 px-3 rounded-lg text-xs font-semibold font-mono-num transition-colors whitespace-nowrap ${
                    canExpand
                      ? 'bg-[var(--accent-blue)] hover:brightness-110 text-[#041322] cursor-pointer'
                      : 'bg-[var(--surface-card)] text-[var(--text-secondary)]/60 border border-[var(--border-subtle)] cursor-not-allowed'
                  }`}
                >
                  {pState.expansionLevel >= MAX_BUSINESS_EXPANSION
                    ? 'Max Expansion'
                    : `Expand · ${formatCurrency(expandCost)}`}
                </HoldToBuyButton>
              </div>

              {/* Staff Assignment */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 flex flex-col justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-primary)] font-semibold">
                    <Users className="w-4 h-4 text-[var(--accent-gold)]" aria-hidden="true" />
                    <span>
                      Staff {pState.assignedStaff} / {MAX_BUSINESS_STAFF}
                    </span>
                  </span>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    +8% gross revenue & +4% operating cost per staff.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pState.assignedStaff <= 0}
                    onClick={() => onAssignStaff(business.id, -1)}
                    aria-label="Remove 1 staff"
                    className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold border transition-colors ${
                      pState.assignedStaff > 0
                        ? 'bg-[var(--surface-card)] border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] cursor-pointer'
                        : 'bg-[var(--surface-card)]/60 border-[var(--border-subtle)]/40 text-[var(--text-secondary)]/40 cursor-not-allowed'
                    }`}
                  >
                    -1
                  </button>
                  <HoldToBuyButton
                    disabled={!canAddStaff}
                    onPurchase={() => onAssignStaff(business.id, 1)}
                    indicatorTone="gold"
                    data-testid="manage-add-staff"
                    className={`flex-1 min-h-[40px] py-2 px-2.5 rounded-lg text-xs font-semibold font-mono-num transition-colors whitespace-nowrap ${
                      canAddStaff
                        ? 'bg-[var(--accent-gold)] hover:brightness-105 text-[#080F20] cursor-pointer'
                        : 'bg-[var(--surface-card)] text-[var(--text-secondary)]/60 border border-[var(--border-subtle)] cursor-not-allowed'
                    }`}
                  >
                    {pState.assignedStaff >= MAX_BUSINESS_STAFF
                      ? 'Full'
                      : `+1 · ${formatCurrency(staffCost)}`}
                  </HoldToBuyButton>
                </div>
              </div>
            </div>

            {/* Upgrade Path */}
            <div className="space-y-2.5 pt-3 border-t border-[var(--border-subtle)]">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Business Upgrade Path
              </h3>
              <div className="space-y-2">
                {business.upgradePath.map((upg) => {
                  const purchased = Boolean(pState.upgrades[upg.id]);
                  const cost = Math.round(business.baseCost * upg.costMultiplier * 100) / 100;
                  const canBuy = !purchased && pState.owned > 0 && state.cash + 1e-6 >= cost;

                  return (
                    <div
                      key={upg.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {upg.name}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">{upg.description}</p>
                      </div>
                      {purchased ? (
                        <StatusBadge
                          label="Active"
                          tone="positive"
                          icon={<Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                        />
                      ) : (
                        <HoldToBuyButton
                          disabled={!canBuy}
                          holdEnabled={false}
                          onPurchase={() => onBuyPathUpgrade(business.id, upg.id)}
                          data-testid={`path-upgrade-${upg.id}`}
                          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold font-mono-num whitespace-nowrap shrink-0 transition-colors ${
                            canBuy
                              ? 'bg-[var(--accent-emerald)] hover:brightness-105 text-[#05121B] cursor-pointer'
                              : 'bg-[var(--surface-card)] text-[var(--text-secondary)]/60 border border-[var(--border-subtle)] cursor-not-allowed'
                          }`}
                        >
                          Buy · {formatCurrency(cost)}
                        </HoldToBuyButton>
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
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
              <p className="text-xs text-[var(--text-secondary)]">Gross Revenue</p>
              <p className="font-mono-num text-base font-bold text-[var(--text-primary)] mt-1">
                <NumberDisplay value={report.grossRevenuePerSec} kind="rate" inspectable />
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
              <p className="text-xs text-[var(--text-secondary)]">Operating Expenses</p>
              <p className="font-mono-num text-base font-bold text-[var(--status-negative)] mt-1">
                -<NumberDisplay value={report.operatingCostPerSec} kind="rate" inspectable />
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
              <p className="text-xs text-[var(--text-secondary)]">Net Profit</p>
              <p className="font-mono-num text-base font-bold text-[var(--status-positive)] mt-1">
                <NumberDisplay value={report.netProfitPerSec} kind="rate" inspectable />
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
              <p className="text-xs text-[var(--text-secondary)]">Hourly ROI</p>
              <p className="font-mono-num text-base font-semibold text-[var(--accent-blue)] mt-1 flex items-center gap-1">
                <TrendingUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{report.roiPerHourPct.toFixed(1)}% / hr</span>
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
              <p className="text-xs text-[var(--text-secondary)]">Capital Invested</p>
              <p className="font-mono-num text-base font-semibold text-[var(--text-primary)] mt-1">
                <NumberDisplay value={report.totalInvested} inspectable />
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
              <p className="text-xs text-[var(--text-secondary)]">Liquidation Value (60%)</p>
              <p className="font-mono-num text-base font-semibold text-[var(--accent-gold)] mt-1">
                <NumberDisplay value={report.estimatedSaleValue} inspectable />
              </p>
            </div>
          </div>
        )}

        {/* Lifecycle Tab (Shutdown & Sale) */}
        {section === 'lifecycle' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Operational Status: {pState.isShutdown ? 'Shut Down (Paused)' : 'Active'}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Shutting down halts both gross revenue and operating expenses while keeping your
                  units and upgrades intact.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleShutdown(business.id)}
                data-testid="manage-toggle-shutdown"
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                  pState.isShutdown
                    ? 'bg-[var(--accent-emerald)] hover:brightness-105 text-[#05121B]'
                    : 'bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-[var(--status-warning)] border border-[var(--border-subtle)]'
                }`}
              >
                <Power className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{pState.isShutdown ? 'Reopen Business' : 'Shut Down'}</span>
              </button>
            </div>

            <div className="rounded-xl border border-[#F16B75]/35 bg-[var(--bg-secondary)] p-4 space-y-3">
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Sell Business Units
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Liquidate units at 60% of current replacement value.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={pState.owned < 1}
                  onClick={() => onSellUnits(business.id, 1)}
                  data-testid="manage-sell-1"
                  className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold font-mono-num inline-flex items-center gap-1.5 ${
                    pState.owned >= 1
                      ? 'bg-[#F16B75]/15 hover:bg-[#F16B75]/25 text-[#F68D95] border border-[#F16B75]/40 cursor-pointer'
                      : 'bg-[var(--surface-card)] text-[var(--text-secondary)]/50 border border-[var(--border-subtle)] cursor-not-allowed'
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
                    className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold font-mono-num border ${
                      pState.owned >= 1
                        ? 'bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] cursor-pointer'
                        : 'bg-[var(--surface-card)]/60 text-[var(--text-secondary)]/50 border-[var(--border-subtle)]/50 cursor-not-allowed'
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
                      className="min-h-[40px] px-4 py-2 rounded-lg bg-[#F16B75] hover:brightness-110 text-[#080F20] text-xs font-bold cursor-pointer"
                    >
                      Confirm Liquidate All
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmSellAll(false)}
                      className="min-h-[40px] px-3 py-2 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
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
