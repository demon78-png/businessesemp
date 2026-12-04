import React from 'react';
import { Check, Lock, UserPlus } from 'lucide-react';
import { ORIGINAL_MANAGERS, getBusinessById } from '../game/catalog';
import { formatCurrency } from '../game/formulas';
import type { GameState, ManagerDefinition } from '../types/game';

interface ManagerRowProps {
  manager: ManagerDefinition;
  businessName: string;
  businessOwned: number;
  hired: boolean;
  affordable: boolean;
  onHire: (managerId: string) => void;
}

const ManagerRow = React.memo(function ManagerRow({
  manager,
  businessName,
  businessOwned,
  hired,
  affordable,
  onHire,
}: ManagerRowProps) {
  const unlocked = businessOwned >= 1;
  const canHire = !hired && unlocked && affordable;

  return (
    <article
      data-testid={`manager-card-${manager.id}`}
      className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="space-y-1 min-w-0">
        <div className="flex items-baseline gap-2.5 flex-wrap">
          <h3 className="font-display text-base font-semibold text-white">
            {manager.name}
          </h3>
          <span className="text-xs text-amber-400 font-medium">{manager.role}</span>
        </div>

        <p className="text-xs text-slate-400">
          Assigned Unit: <strong className="text-slate-200">{businessName}</strong> · Owned: {businessOwned}
        </p>

        <p className="text-sm text-slate-300 pt-0.5">{manager.description}</p>

        <p className="text-xs text-emerald-400 font-mono-num">
          Effect: +{Math.round((manager.incomeMultiplier - 1) * 100)}% {businessName} income · +{(manager.offlineBonus * 100).toFixed(1)}% offline efficiency
        </p>
      </div>

      <div className="shrink-0">
        {hired ? (
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-sm font-semibold whitespace-nowrap">
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>Hired</span>
          </span>
        ) : !unlocked ? (
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800/70 text-slate-400 border border-slate-700/50 text-sm font-medium whitespace-nowrap">
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>Own {businessName}</span>
          </span>
        ) : (
          <button
            type="button"
            disabled={!canHire}
            onClick={() => onHire(manager.id)}
            data-testid={`hire-${manager.id}`}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-semibold font-mono-num transition-colors whitespace-nowrap flex items-center gap-2 ${
              canHire
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                : 'bg-slate-800/70 text-slate-500 border border-slate-700/50 cursor-not-allowed'
            }`}
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>Hire · {formatCurrency(manager.cost)}</span>
          </button>
        )}
      </div>
    </article>
  );
});

interface ManagersViewProps {
  state: GameState;
  onHireManager: (managerId: string) => void;
}

export function ManagersView({ state, onHireManager }: ManagersViewProps) {
  const hiredCount = ORIGINAL_MANAGERS.filter((m) => state.managers[m.id]).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Managers</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          {hiredCount} of 9 business managers hired · Each manager directly boosts their assigned business output and offline efficiency
        </p>
      </div>

      <div className="space-y-3">
        {ORIGINAL_MANAGERS.map((mgr) => {
          const business = getBusinessById(mgr.businessId);
          const businessOwned = state.businesses[mgr.businessId]?.owned ?? 0;
          const hired = Boolean(state.managers[mgr.id]);

          return (
            <ManagerRow
              key={mgr.id}
              manager={mgr}
              businessName={business ? business.name : mgr.businessId}
              businessOwned={businessOwned}
              hired={hired}
              affordable={state.cash + 1e-6 >= mgr.cost}
              onHire={onHireManager}
            />
          );
        })}
      </div>
    </div>
  );
}
