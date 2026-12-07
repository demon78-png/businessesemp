import { useMemo, useState } from 'react';
import {
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Factory,
  FlaskConical,
  Globe,
  Landmark,
  Lock,
  Megaphone,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  calculateResearchModifiers,
  formatCurrency,
  isResearchPrerequisitesMet,
} from '../game/formulas';
import {
  RESEARCH_BRANCHES,
  RESEARCH_GRANTS,
  RESEARCH_NODES,
  getResearchNodeById,
} from '../game/researchCatalog';
import type { GameState, ResearchBranchId, ResearchNodeDefinition } from '../types/game';
import researchBannerImg from '../assets/images/research_innovation_lab_1796554199021.webp';
import {
  HoldToBuyButton,
  MetricCard,
  NumberDisplay,
  SectionCard,
  StatusBadge,
} from './ui';

interface ResearchViewProps {
  state: GameState;
  onResearchNode: (nodeId: string) => boolean | void;
  onFundGrant: (grantId: string) => boolean | void;
}

const BRANCH_ICONS: Record<ResearchBranchId, typeof Cpu> = {
  automation: Cpu,
  finance: Landmark,
  ai: BrainCircuit,
  manufacturing: Factory,
  marketing: Megaphone,
  global_ops: Globe,
};

export function ResearchView({
  state,
  onResearchNode,
  onFundGrant,
}: ResearchViewProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('auto_1');
  const [branchFilter, setBranchFilter] = useState<ResearchBranchId | 'all'>('all');
  const [bannerImgError, setBannerImgError] = useState(false);

  const mods = calculateResearchModifiers(state);
  const selectedNode: ResearchNodeDefinition =
    getResearchNodeById(selectedNodeId) ?? RESEARCH_NODES[0];
  const selectedBranch = RESEARCH_BRANCHES.find((b) => b.id === selectedNode.branchId);
  const selectedUnlocked = Boolean(state.research.unlockedNodes[selectedNode.id]);
  const selectedPrereqMet = isResearchPrerequisitesMet(selectedNode, state);
  const selectedCanAffordRp = state.research.researchPoints + 1e-6 >= selectedNode.rpCost;
  const selectedCanAffordCash = state.cash + 1e-6 >= selectedNode.cashCost;
  const selectedCanResearch =
    !selectedUnlocked && selectedPrereqMet && selectedCanAffordRp && selectedCanAffordCash;

  const visibleBranches = useMemo(
    () =>
      branchFilter === 'all'
        ? RESEARCH_BRANCHES
        : RESEARCH_BRANCHES.filter((b) => b.id === branchFilter),
    [branchFilter]
  );

  const activeEffectsList = useMemo(() => {
    return [
      { label: 'Business Revenue', value: `${mods.revenueMultiplier.toFixed(2)}x` },
      { label: 'Operating Cost Cut', value: `-${(mods.operatingCostReduction * 100).toFixed(0)}%` },
      { label: 'Manager Output', value: `${mods.managerBonusMultiplier.toFixed(2)}x` },
      { label: 'Manual Click Power', value: `${mods.clickMultiplier.toFixed(2)}x` },
      { label: 'Bank Yield Boost', value: `${mods.bankYieldMultiplier.toFixed(2)}x` },
      { label: 'Dividend Multiplier', value: `${mods.dividendYieldMultiplier.toFixed(2)}x` },
      { label: 'Corp Tax Relief', value: `-${(mods.taxRateReduction * 100).toFixed(0)}%` },
      { label: 'Credit Limit Bonus', value: `+${(mods.borrowingLimitBonus * 100).toFixed(0)}%` },
      { label: 'Offline Bonus', value: `+${(mods.offlineEfficiencyBonus * 100).toFixed(0)}%` },
      { label: 'HR Productivity', value: `+${(mods.hrProductivityBonus * 100).toFixed(0)}%` },
      { label: 'Global Demand', value: `+${(mods.globalDemandBonus * 100).toFixed(0)}%` },
      { label: 'Expansion Discount', value: `-${(mods.expansionCostDiscount * 100).toFixed(0)}%` },
    ];
  }, [mods]);

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Page Header Banner */}
      <section className="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative z-10 lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-tight text-[var(--text-primary)]">
                Research &amp; Development
              </h1>
              <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-2xl leading-relaxed">
                Generate Research Points passively or via R&amp;D grants to unlock technologies across 6 corporate branches.
              </p>
            </div>

            <div
              role="group"
              aria-label="Filter research branches"
              className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-x-auto max-w-full self-start"
            >
              <button
                type="button"
                aria-pressed={branchFilter === 'all'}
                onClick={() => setBranchFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  branchFilter === 'all'
                    ? 'bg-[var(--accent-blue)] text-[#080F20]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
                }`}
              >
                All Branches
              </button>
              {RESEARCH_BRANCHES.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={branchFilter === b.id}
                  onClick={() => {
                    setBranchFilter(b.id);
                    const firstNode = RESEARCH_NODES.find((n) => n.branchId === b.id);
                    if (firstNode) setSelectedNodeId(firstNode.id);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    branchFilter === b.id
                      ? 'bg-[var(--accent-blue)] text-[#080F20]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
                  }`}
                >
                  {b.name}
                </button>
              ))}
            </div>
          </div>

          <div className="relative lg:col-span-4 h-24 lg:h-auto lg:min-h-full overflow-hidden bg-[var(--bg-primary)]">
            {!bannerImgError ? (
              <img
                src={researchBannerImg}
                alt="Clean minimalist corporate research and quantum innovation laboratory"
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                onError={() => setBannerImgError(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0F2038] via-[#0B1424] to-[#162742]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[var(--surface-card)] via-[#111F33]/50 to-transparent hidden lg:block" />
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-card)] via-transparent to-transparent lg:hidden" />
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Research Points"
          tone="blue"
          icon={<FlaskConical className="w-4 h-4" />}
          value={
            <span data-testid="research-rp-balance">
              {state.research.researchPoints.toFixed(1)} RP
            </span>
          }
          detail="Available to spend"
        />

        <MetricCard
          label="RP Generation / sec"
          tone="positive"
          icon={<Sparkles className="w-4 h-4" />}
          value={
            <span data-testid="research-rp-rate">
              +{mods.rpPerSec.toFixed(2)} RP/s
            </span>
          }
          detail="Lab + Rank passive output"
        />

        <MetricCard
          label="Technologies Unlocked"
          tone="neutral"
          icon={<CheckCircle2 className="w-4 h-4" />}
          value={
            <span data-testid="research-unlocked-count">
              {mods.unlockedCount} / {mods.totalNodes}
            </span>
          }
          detail={`${Math.round((mods.unlockedCount / Math.max(1, mods.totalNodes)) * 100)}% completed`}
        />

        <MetricCard
          label="Revenue Multiplier"
          tone="gold"
          icon={<TrendingUp className="w-4 h-4" />}
          value={
            <span data-testid="research-revenue-bonus">
              {mods.revenueMultiplier.toFixed(2)}x
            </span>
          }
          detail="Compounds with Rank & Prestige"
        />
      </section>

      {/* Main Tech Tree + Node Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 6-Branch Tech Tree */}
        <SectionCard
          title="Corporate Technology Tree"
          description="Select any node to inspect prerequisites, funding costs, and simulation bonuses"
          className="lg:col-span-7"
          contentClassName="space-y-4"
        >
          {visibleBranches.map((branch) => {
            const Icon = BRANCH_ICONS[branch.id];
            const nodes = RESEARCH_NODES.filter((n) => n.branchId === branch.id).sort(
              (a, b) => a.tier - b.tier
            );
            const branchDone = nodes.filter((n) => state.research.unlockedNodes[n.id]).length;

            return (
              <div
                key={branch.id}
                data-testid={`research-branch-${branch.id}`}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3.5 sm:p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 text-[var(--accent-blue)] shrink-0" aria-hidden="true" />
                    <h3 className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
                      {branch.name}
                    </h3>
                  </div>
                  <StatusBadge
                    label={`${branchDone} / ${nodes.length}`}
                    tone={branchDone === nodes.length ? 'positive' : 'neutral'}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {nodes.map((node) => {
                    const unlocked = Boolean(state.research.unlockedNodes[node.id]);
                    const prereqMet = isResearchPrerequisitesMet(node, state);
                    const affordable =
                      state.research.researchPoints + 1e-6 >= node.rpCost &&
                      state.cash + 1e-6 >= node.cashCost;
                    const isSelected = node.id === selectedNode.id;

                    const toneClasses = unlocked
                      ? 'bg-[#24C78A]/12 border-[#24C78A]/45 text-[var(--text-primary)]'
                      : prereqMet
                        ? affordable
                          ? 'bg-[#38A9F4]/12 border-[#38A9F4]/50 text-[var(--text-primary)]'
                          : 'bg-[var(--surface-card)] border-[#EAB45B]/40 text-[var(--text-primary)]'
                        : 'bg-[var(--bg-primary)]/70 border-[var(--border-subtle)] text-[var(--text-secondary)] opacity-80';

                    return (
                      <button
                        key={node.id}
                        type="button"
                        data-testid={`research-node-${node.id}`}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedNodeId(node.id)}
                        className={`text-left rounded-lg border p-3 transition-colors cursor-pointer space-y-1.5 ${toneClasses} ${
                          isSelected
                            ? 'ring-2 ring-[var(--accent-blue)]'
                            : 'hover:border-[var(--accent-blue)]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                            Tier {node.tier}
                          </span>
                          {unlocked ? (
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-[var(--status-positive)] shrink-0"
                              aria-hidden="true"
                            />
                          ) : !prereqMet ? (
                            <Lock className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
                          ) : null}
                        </div>

                        <p className="text-xs font-semibold leading-snug line-clamp-2">
                          {node.name}
                        </p>

                        <p className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                          {unlocked
                            ? 'Completed'
                            : `${node.rpCost} RP · ${formatCurrency(node.cashCost)}`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </SectionCard>

        {/* Node Inspector Panel */}
        <aside className="lg:col-span-5 space-y-5">
          <SectionCard
            testId="research-inspector"
            elevated
            contentClassName="space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono-num text-[var(--accent-blue)] font-semibold">
                  {selectedBranch?.name ?? selectedNode.branchId} · Tier {selectedNode.tier}
                </p>
                <h2 className="font-display text-xl font-bold text-[var(--text-primary)] mt-0.5">
                  {selectedNode.name}
                </h2>
              </div>

              <StatusBadge
                label={
                  selectedUnlocked
                    ? 'Researched'
                    : selectedPrereqMet
                      ? 'Available'
                      : 'Locked'
                }
                tone={
                  selectedUnlocked
                    ? 'positive'
                    : selectedPrereqMet
                      ? 'warning'
                      : 'neutral'
                }
              />
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {selectedNode.description}
            </p>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                Simulation Impact
              </p>
              <p className="text-sm font-semibold text-[var(--status-positive)]">
                {selectedNode.effectSummary}
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Research Points Cost</span>
                <span
                  className={`font-mono-num font-semibold ${
                    selectedUnlocked || selectedCanAffordRp
                      ? 'text-[var(--accent-blue)]'
                      : 'text-[var(--status-negative)]'
                  }`}
                >
                  {selectedNode.rpCost} RP
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Funding Required</span>
                <NumberDisplay
                  value={selectedNode.cashCost}
                  inspectable
                  className={`font-semibold ${
                    selectedUnlocked || selectedCanAffordCash
                      ? 'text-[var(--status-positive)]'
                      : 'text-[var(--status-negative)]'
                  }`}
                />
              </div>
              {selectedNode.prerequisiteIds.length > 0 && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <span className="text-[var(--text-secondary)]">Prerequisite</span>
                  <span
                    className={`font-medium text-right ${
                      selectedPrereqMet ? 'text-[var(--status-positive)]' : 'text-[var(--status-warning)]'
                    }`}
                  >
                    {selectedNode.prerequisiteIds
                      .map((id) => getResearchNodeById(id)?.name ?? id)
                      .join(', ')}
                  </span>
                </div>
              )}
            </div>

            <HoldToBuyButton
              data-testid="research-unlock-btn"
              disabled={!selectedCanResearch}
              holdEnabled={false}
              onPurchase={() => onResearchNode(selectedNode.id)}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#22DFA6] disabled:bg-[var(--bg-secondary)] disabled:text-[var(--text-secondary)] disabled:border disabled:border-[var(--border-subtle)] text-[#080F20] text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {selectedUnlocked ? (
                <>
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Technology Active</span>
                </>
              ) : !selectedPrereqMet ? (
                <>
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Complete Prerequisite First</span>
                </>
              ) : !selectedCanAffordRp ? (
                <span>Need {(selectedNode.rpCost - state.research.researchPoints).toFixed(1)} More RP</span>
              ) : !selectedCanAffordCash ? (
                <span>Insufficient Cash ({formatCurrency(selectedNode.cashCost)})</span>
              ) : (
                <>
                  <FlaskConical className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Research Technology</span>
                </>
              )}
            </HoldToBuyButton>
          </SectionCard>

          {/* R&D Lab Grants */}
          <SectionCard
            title="R&D Lab Grants"
            description="Invest corporate cash into lab sprints for immediate Research Points and XP"
            contentClassName="space-y-2.5"
          >
            {RESEARCH_GRANTS.map((grant) => {
              const canFund = state.cash + 1e-6 >= grant.cashCost;
              return (
                <div
                  key={grant.id}
                  className="rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {grant.name} ·{' '}
                      <span className="font-mono-num text-[var(--accent-blue)]">+{grant.rpGain} RP</span>
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                      {grant.description}
                    </p>
                  </div>
                  <HoldToBuyButton
                    data-testid={`grant-fund-${grant.id}`}
                    disabled={!canFund}
                    indicatorTone="blue"
                    onPurchase={() => onFundGrant(grant.id)}
                    className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] disabled:bg-[var(--surface-card)] disabled:text-[var(--text-secondary)] disabled:border disabled:border-[var(--border-subtle)] text-[#080F20] text-xs font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                  >
                    Fund · {formatCurrency(grant.cashCost)}
                  </HoldToBuyButton>
                </div>
              );
            })}
          </SectionCard>
        </aside>
      </div>

      {/* Active Modifiers Strip */}
      <SectionCard
        title="Active R&D Portfolio Multipliers"
        action={
          <span className="font-mono-num text-xs text-[var(--text-secondary)]">
            Total RP Earned: {state.research.totalResearchPointsEarned.toFixed(1)}
          </span>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          {activeEffectsList.map((fx) => (
            <div
              key={fx.label}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3"
            >
              <p className="text-[var(--text-secondary)] truncate">{fx.label}</p>
              <p className="font-mono-num text-sm font-bold text-[var(--text-primary)] mt-0.5">
                {fx.value}
              </p>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
