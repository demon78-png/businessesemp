import { AlertTriangle, Clock, Crown } from 'lucide-react';
import { formatCurrency, formatDuration, formatRate } from '../game/formulas';
import type { OfflineEarningsSummary } from '../types/game';

interface OfflineEarningsModalProps {
  summary: OfflineEarningsSummary;
  onClaim: () => void;
}

export function OfflineEarningsModal({ summary, onClaim }: OfflineEarningsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#0F192D] p-6 space-y-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="offline-modal-title" className="font-display text-xl font-bold text-white">
              Welcome Back
            </h2>
            <p className="text-xs text-slate-400">
              Offline earnings accumulated while you were away
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4 space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Time Away</span>
            <span className="font-mono-num text-slate-200">
              {formatDuration(summary.cappedSeconds)}
              {summary.elapsedSeconds > summary.cappedSeconds ? ' (8h max cap)' : ''}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Base Rate</span>
            <span className="font-mono-num text-slate-200">{formatRate(summary.incomePerSec)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Offline Efficiency</span>
            <span className="font-mono-num text-blue-400">{Math.round(summary.efficiency * 100)}%</span>
          </div>
          <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
            <span className="font-semibold text-white">Net Offline Profit</span>
            <span className="font-mono-num text-lg font-bold text-emerald-400">
              +{formatCurrency(summary.amount)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClaim}
          data-testid="claim-offline-button"
          className="w-full min-h-[44px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer"
        >
          Claim {formatCurrency(summary.amount)}
        </button>
      </div>
    </div>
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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="prestige-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
    >
      <div className="w-full max-w-md rounded-xl border border-amber-500/40 bg-[#0F192D] p-6 space-y-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Crown className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="prestige-confirm-title" className="font-display text-xl font-bold text-white">
              Confirm Prestige
            </h2>
            <p className="text-xs text-slate-400">
              Start a fresh run with permanent corporate multipliers
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">
          You will claim <strong className="font-mono-num text-amber-400">+{claimablePoints} Prestige Point(s)</strong>, raising your permanent multiplier to <strong className="font-mono-num text-emerald-400">{newMultiplier.toFixed(2)}x</strong> and starting the next run with <strong className="font-mono-num text-blue-400">{headStartRp} RP</strong>. Your Corporate Rank, XP, and Achievements stay intact while cash, businesses, finance, staff, global branches, and researched tech nodes reset.
        </p>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-testid="confirm-prestige-button"
            className="min-h-[42px] px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold transition-colors cursor-pointer"
          >
            Confirm Prestige
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResetConfirmModalProps {
  onCancel: () => void;
  onConfirm: () => void;
}

export function ResetConfirmModal({ onCancel, onConfirm }: ResetConfirmModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
    >
      <div className="w-full max-w-md rounded-xl border border-rose-500/40 bg-[#0F192D] p-6 space-y-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="reset-confirm-title" className="font-display text-xl font-bold text-white">
              Reset Entire Game?
            </h2>
            <p className="text-xs text-slate-400">This action cannot be undone</p>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">
          All cash, owned businesses, upgrades, managers, statistics, and prestige points will be permanently erased.
        </p>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            data-testid="cancel-reset-button"
            className="min-h-[42px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-testid="confirm-reset-button"
            className="min-h-[42px] px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold transition-colors cursor-pointer"
          >
            Permanently Reset
          </button>
        </div>
      </div>
    </div>
  );
}
