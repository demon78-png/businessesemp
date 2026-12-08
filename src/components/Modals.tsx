import { AlertTriangle, Clock, Crown } from 'lucide-react';
import {
  formatCompactCount,
  formatCurrency,
  formatDuration,
  formatMultiplier,
  formatRate,
} from '../game/formulas';
import type { OfflineEarningsSummary } from '../types/game';
import { ConfirmDialog } from './ui/ConfirmDialog';

interface OfflineEarningsModalProps {
  summary: OfflineEarningsSummary;
  onClaim: () => void;
}

export function OfflineEarningsModal({ summary, onClaim }: OfflineEarningsModalProps) {
  return (
    <ConfirmDialog
      title="Welcome Back"
      titleId="offline-modal-title"
      subtitle="Offline earnings accumulated while you were away"
      closeOnBackdrop={false}
      accentBorderClass="border-[#19C995]/35"
      icon={
        <div className="w-11 h-11 rounded-xl bg-[#19C995]/14 border border-[#19C995]/30 flex items-center justify-center text-[var(--accent-emerald)]">
          <Clock className="w-5 h-5" aria-hidden="true" />
        </div>
      }
      footer={
        <button
          type="button"
          onClick={onClaim}
          data-testid="claim-offline-button"
          className="w-full min-h-[44px] rounded-lg bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] text-[#080F20] font-display font-bold text-sm transition-colors cursor-pointer"
        >
          Claim {formatCurrency(summary.amount)}
        </button>
      }
    >
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-2 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[var(--text-secondary)]">Time Away</span>
          <span className="font-mono-num text-[var(--text-primary)]">
            {formatDuration(summary.cappedSeconds)}
            {summary.elapsedSeconds > summary.cappedSeconds ? ' (8h max cap)' : ''}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[var(--text-secondary)]">Base Rate</span>
          <span className="font-mono-num text-[var(--text-primary)]">
            {formatRate(summary.incomePerSec)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[var(--text-secondary)]">Offline Efficiency</span>
          <span className="font-mono-num text-[var(--accent-blue)]">
            {Math.round(summary.efficiency * 100)}%
          </span>
        </div>
        <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <span className="font-semibold text-[var(--text-primary)]">Net Offline Profit</span>
          <span className="font-mono-num text-lg font-bold text-[var(--accent-emerald)]">
            +{formatCurrency(summary.amount)}
          </span>
        </div>
      </div>
    </ConfirmDialog>
  );
}

interface PrestigeConfirmModalProps {
  claimablePoints: number;
  newMultiplier: number;
  headStartRp?: number;
  onCancel: () => void;
  onConfirm: () => void;
}

export function PrestigeConfirmModal({
  claimablePoints,
  newMultiplier,
  headStartRp = 0,
  onCancel,
  onConfirm,
}: PrestigeConfirmModalProps) {
  return (
    <ConfirmDialog
      title="Confirm Prestige"
      titleId="prestige-confirm-title"
      subtitle="Start a fresh run with permanent corporate multipliers"
      onClose={onCancel}
      accentBorderClass="border-[#D6AD55]/40"
      icon={
        <div className="w-11 h-11 rounded-xl bg-[#D6AD55]/14 border border-[#D6AD55]/35 flex items-center justify-center text-[var(--accent-gold)]">
          <Crown className="w-5 h-5" aria-hidden="true" />
        </div>
      }
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[42px] px-4 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm font-semibold transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-testid="confirm-prestige-button"
            className="min-h-[42px] px-5 py-2 rounded-lg bg-[var(--accent-gold)] hover:bg-[#E1BC6A] text-[#080F20] text-sm font-bold transition-colors cursor-pointer"
          >
            Confirm Prestige
          </button>
        </>
      }
    >
      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
        You will claim{' '}
        <strong className="font-mono-num text-[var(--accent-gold)]">
          +{formatCompactCount(claimablePoints)} Prestige Point(s)
        </strong>
        , raising your permanent multiplier to{' '}
        <strong className="font-mono-num text-[var(--accent-emerald)]">
          {formatMultiplier(newMultiplier)}
        </strong>{' '}
        and starting the next run with{' '}
        <strong className="font-mono-num text-[var(--accent-blue)]">
          {formatCompactCount(headStartRp)} RP
        </strong>
        . Your Corporate Rank, XP, and Achievements stay intact while cash, businesses, finance,
        staff, global branches, and researched tech nodes reset.
      </p>
    </ConfirmDialog>
  );
}

interface ResetConfirmModalProps {
  onCancel: () => void;
  onConfirm: () => void;
}

export function ResetConfirmModal({ onCancel, onConfirm }: ResetConfirmModalProps) {
  return (
    <ConfirmDialog
      title="Reset Entire Game?"
      titleId="reset-confirm-title"
      subtitle="This action cannot be undone"
      onClose={onCancel}
      accentBorderClass="border-[#F16B75]/45"
      icon={
        <div className="w-11 h-11 rounded-xl bg-[#F16B75]/14 border border-[#F16B75]/35 flex items-center justify-center text-[var(--status-negative)]">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </div>
      }
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            data-testid="cancel-reset-button"
            className="min-h-[42px] px-4 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--bg-secondary)] text-[var(--text-primary)] text-sm font-semibold transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-testid="confirm-reset-button"
            className="min-h-[42px] px-5 py-2 rounded-lg bg-[var(--status-negative)] hover:bg-[#F5828B] text-[#080F20] text-sm font-bold transition-colors cursor-pointer"
          >
            Permanently Reset
          </button>
        </>
      }
    >
      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
        All cash, owned businesses, upgrades, managers, statistics, and prestige points will be
        permanently erased.
      </p>
    </ConfirmDialog>
  );
}

interface ConglomerateVictoryModalProps {
  netWorth: number;
  marketSharePct: number;
  rivalBuyouts: number;
  legacyMultiplier: number;
  onContinue: () => void;
  onOpenMastery: () => void;
}

export function ConglomerateVictoryModal({
  netWorth,
  marketSharePct,
  rivalBuyouts,
  legacyMultiplier,
  onContinue,
  onOpenMastery,
}: ConglomerateVictoryModalProps) {
  return (
    <ConfirmDialog
      title="Supreme Conglomerate Victory"
      titleId="victory-modal-title"
      subtitle="Apex Global Monopoly Achieved"
      testId="conglomerate-victory-modal"
      maxWidthClass="max-w-lg"
      accentBorderClass="border-[#D6AD55]/50"
      onClose={onContinue}
      icon={
        <div className="w-12 h-12 rounded-xl bg-[#D6AD55]/14 border border-[#D6AD55]/40 flex items-center justify-center text-[var(--accent-gold)]">
          <Crown className="w-6 h-6" aria-hidden="true" />
        </div>
      }
      footer={
        <>
          <button
            type="button"
            onClick={onOpenMastery}
            className="min-h-[42px] px-4 py-2 rounded-lg border border-[#D6AD55]/35 bg-[var(--surface-card)] hover:bg-[var(--bg-secondary)] text-[var(--accent-gold)] text-sm font-semibold transition-colors cursor-pointer"
          >
            View Mastery Seals
          </button>
          <button
            type="button"
            onClick={onContinue}
            data-testid="victory-continue-button"
            className="min-h-[42px] px-5 py-2 rounded-lg bg-[var(--accent-gold)] hover:bg-[#E1BC6A] text-[#080F20] text-sm font-bold transition-colors cursor-pointer"
          >
            Continue Endless Mode
          </button>
        </>
      }
    >
      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
        Your enterprise has reached sovereign global dominance across international markets,
        corporate R&amp;D, and strategic M&amp;A buyouts. Claim your Sovereign Legacy Seal on the
        Progression screen and continue building indefinitely in Endless Mode.
      </p>

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 text-xs">
        <div>
          <p className="text-[var(--text-secondary)]">Empire Net Worth</p>
          <p className="font-mono-num text-base font-bold text-[var(--accent-gold)] mt-0.5">
            {formatCurrency(netWorth)}
          </p>
        </div>
        <div>
          <p className="text-[var(--text-secondary)]">Global Market Share</p>
          <p className="font-mono-num text-base font-bold text-[var(--accent-emerald)] mt-0.5">
            {marketSharePct.toFixed(1)}%
          </p>
        </div>
        <div>
          <p className="text-[var(--text-secondary)]">Rival Buyouts</p>
          <p className="font-mono-num text-base font-bold text-[var(--accent-blue)] mt-0.5">
            {rivalBuyouts} / 6 Consolidated
          </p>
        </div>
        <div>
          <p className="text-[var(--text-secondary)]">Legacy Multiplier</p>
          <p className="font-mono-num text-base font-bold text-[var(--text-primary)] mt-0.5">
            {legacyMultiplier.toFixed(2)}x
          </p>
        </div>
      </div>
    </ConfirmDialog>
  );
}
