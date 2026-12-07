import React from 'react';
import { Check, Lock, UserPlus, Users } from 'lucide-react';
import { ORIGINAL_MANAGERS, getBusinessById } from '../game/catalog';
import { formatCurrency } from '../game/formulas';
import type { GameState, ManagerDefinition } from '../types/game';
import { SectionCard, StatusBadge } from './ui';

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
      className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="space-y-1 min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
            {manager.name}
          </h3>
          <span className="text-xs text-[var(--accent-gold)] font-medium">{manager.role}</span>
        </div>

        <p className="text-xs text-[var(--text-secondary)]">
          Assigned Unit:{' '}
          <strong className="text-[var(--text-primary)] font-medium">{businessName}</strong> ·
          Owned <span className="font-mono-num">{businessOwned.toLocaleString('en-US')}</span>
        </p>

        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed pt-0.5">
          {manager.description}
        </p>

        <p className="text-xs text-[var(--status-positive)] font-mono-num">
          Effect: +{Math.round((manager.incomeMultiplier - 1) * 100)}% {businessName} income · +
          {(manager.offlineBonus * 100).toFixed(1)}% offline efficiency
        </p>
      </div>

      <div className="shrink-0">
        {hired ? (
          <StatusBadge
            label="Hired"
            tone="positive"
            icon={<Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          />
        ) : !unlocked ? (
          <StatusBadge
            label={`Own ${businessName}`}
            tone="neutral"
            icon={<Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          />
        ) : (
          <button
            type="button"
            disabled={!canHire}
            onClick={() => onHire(manager.id)}
            data-testid={`hire-${manager.id}`}
            aria-label={`Hire ${manager.name} for ${formatCurrency(manager.cost)}`}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-semibold font-mono-num transition-colors whitespace-nowrap flex items-center gap-2 ${
              canHire
                ? 'bg-[var(--accent-emerald)] hover:brightness-105 text-[#05121B] cursor-pointer'
                : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]/60 border border-[var(--border-subtle)] cursor-not-allowed'
            }`}
          >
            <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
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
    <SectionCard
      title="Unit Managers"
      description="Each executive unit manager multiplies their assigned operation's output and adds offline efficiency"
      action={
        <StatusBadge
          label={`${hiredCount} / ${ORIGINAL_MANAGERS.length} Hired`}
          tone={hiredCount === ORIGINAL_MANAGERS.length ? 'positive' : 'gold'}
          icon={<Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
        />
      }
    >
      <div className="divide-y divide-[var(--border-subtle)]">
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
    </SectionCard>
  );
}
