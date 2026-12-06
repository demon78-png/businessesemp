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
import researchBannerImg from '../assets/images/research_innovation_lab_1796554199021.jpg';

interface ResearchViewProps {
  state: GameState;
  onResearchNode: (nodeId: string) => void;
  onFundGrant: (grantId: string) => void;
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
    const items: { label: string; value: string }[] = [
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
    return items;
  }, [mods]);

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Page Header Banner */}
      <section className="relative overflow-hidden rounded-xl border border-slate-800/80 bg-[#0D1628]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative z-10 lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-white">
                Research & Development
              </h1>
              <p className="text-sm text-slate-300 mt-1 max-w-2xl">
                Generate Research Points passively or via R&amp;D grants to unlock technologies across 6 corporate branches
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0A1222]/90 border border-slate-800/80 overflow-x-auto max-w-full self-start">
              <button
                type="button"
                onClick={() => setBranchFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  branchFilter === 'all'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                All Branches
              </button>
              {RESEARCH_BRANCHES.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setBranchFilter(b.id);
                    const firstNode = RESEARCH_NODES.find((n) => n.branchId === b.id);
                    if (firstNode) setSelectedNodeId(firstNode.id);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    branchFilter === b.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  {b.name}
                </button>
              ))}
            </div>
          </div>

          <div className="relative lg:col-span-4 h-24 lg:h-auto lg:min-h-full overflow-hidden bg-slate-950">
            {!bannerImgError ? (
              <img
                src={researchBannerImg}
                alt="Clean minimalist corporate research and quantum innovation laboratory"
                referrerPolicy="no-referrer"
                onError={() => setBannerImgError(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0F2038] via-[#0B1424] to-[#162742]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#0D1628] via-[#0D1628]/45 to-transparent hidden lg:block" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D1628] via-transparent to-transparent lg:hidden" />
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Research Points</p>
          <p
            data-testid="research-rp-balance"
            className="font-mono-num text-xl font-bold text-blue-400 mt-1"
          >
            {state.research.researchPoints.toFixed(1)} RP
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">RP Generation / sec</p>
          <p
            data-testid="research-rp-rate"
            className="font-mono-num text-xl font-bold text-emerald-400 mt-1"
          >
            +{mods.rpPerSec.toFixed(2)} RP/s
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Technologies Unlocked</p>
          <p
            data-testid="research-unlocked-count"
            className="font-mono-num text-xl font-bold text-white mt-1"
          >
            {mods.unlockedCount} / {mods.totalNodes}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Revenue Multiplier</p>
          <p
            data-testid="research-revenue-bonus"
            className="font-mono-num text-xl font-bold text-amber-400 mt-1"
          >
            {mods.revenueMultiplier.toFixed(2)}x
          </p>
        </div>
      </section>

      {/* Main Tech Tree + Node Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 6-Branch Tech Tree */}
        <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-blue-400" aria-hidden="true" />
              <span>Corporate Technology Tree</span>
            </h2>
            <span className="text-xs text-slate-400">
              Select a node to inspect prerequisites and research
            </span>
          </div>

          <div className="space-y-4">
            {visibleBranches.map((branch) => {
              const Icon = BRANCH_ICONS[branch.id];
              const nodes = RESEARCH_NODES.filter((n) => n.branchId === branch.id).sort(
                (a, b) => a.tier - b.tier
              );

              return (
                <div
                  key={branch.id}
                  data-testid={`research-branch-${branch.id}`}
                  className="rounded-lg border border-slate-800 bg-[#0A1222] p-3.5 sm:p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
                      <h3 className="font-display text-sm font-semibold text-white truncate">
                        {branch.name}
                      </h3>
                    </div>
                    <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                      {nodes.filter((n) => state.research.unlockedNodes[n.id]).length} / {nodes.length}
                    </span>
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
                        ? 'bg-emerald-500/12 border-emerald-500/45 text-white'
                        : prereqMet
                          ? affordable
                            ? 'bg-blue-600/15 border-blue-500/50 text-white'
                            : 'bg-slate-900 border-amber-500/35 text-slate-100'
                          : 'bg-slate-900/60 border-slate-800 text-slate-500';

                      return (
                        <button
                          key={node.id}
                          type="button"
                          data-testid={`research-node-${node.id}`}
                          onClick={() => setSelectedNodeId(node.id)}
                          className={`text-left rounded-lg border p-3 transition-colors cursor-pointer space-y-1.5 ${toneClasses} ${
                            isSelected ? 'ring-2 ring-white/80' : 'hover:border-slate-500'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              Tier {node.tier}
                            </span>
                            {unlocked ? (
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                                aria-hidden="true"
                              />
                            ) : !prereqMet ? (
                              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                            ) : null}
                          </div>

                          <p className="text-xs font-semibold leading-snug line-clamp-2">
                            {node.name}
                          </p>

                          <p className="font-mono-num text-[11px] text-slate-400">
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
          </div>
        </section>

        {/* Node Inspector Panel */}
        <aside className="lg:col-span-5 space-y-5">
          <section
            data-testid="research-inspector"
            className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono-num text-blue-400 font-semibold">
                  {selectedBranch?.name ?? selectedNode.branchId} · Tier {selectedNode.tier}
                </p>
                <h2 className="font-display text-xl font-bold text-white mt-0.5">
                  {selectedNode.name}
                </h2>
              </div>

              <span
                className={`text-xs font-semibold font-mono-num shrink-0 ${
                  selectedUnlocked
                    ? 'text-emerald-400'
                    : selectedPrereqMet
                      ? 'text-amber-400'
                      : 'text-slate-500'
                }`}
              >
                {selectedUnlocked
                  ? 'Researched'
                  : selectedPrereqMet
                    ? 'Available'
                    : 'Locked'}
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {selectedNode.description}
            </p>

            <div className="rounded-lg bg-slate-900/75 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                Simulation Impact
              </p>
              <p className="text-sm font-semibold text-emerald-400">
                {selectedNode.effectSummary}
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Research Points Cost</span>
                <span
                  className={`font-mono-num font-semibold ${
                    selectedUnlocked || selectedCanAffordRp
                      ? 'text-blue-400'
                      : 'text-rose-400'
                  }`}
                >
                  {selectedNode.rpCost} RP
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Funding Required</span>
                <span
                  className={`font-mono-num font-semibold ${
                    selectedUnlocked || selectedCanAffordCash
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                >
                  {formatCurrency(selectedNode.cashCost)}
                </span>
              </div>
              {selectedNode.prerequisiteIds.length > 0 && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                  <span className="text-slate-400">Prerequisite</span>
                  <span
                    className={`font-medium text-right ${
                      selectedPrereqMet ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {selectedNode.prerequisiteIds
                      .map((id) => getResearchNodeById(id)?.name ?? id)
                      .join(', ')}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid="research-unlock-btn"
              disabled={!selectedCanResearch}
              onClick={() => onResearchNode(selectedNode.id)}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {selectedUnlocked ? (
                <>
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Technology Active</span>
                </>
              ) : !selectedPrereqMet ? (
                <>
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>Complete Prerequisite First</span>
                </>
              ) : !selectedCanAffordRp ? (
                <span>Need {(selectedNode.rpCost - state.research.researchPoints).toFixed(1)} More RP</span>
              ) : !selectedCanAffordCash ? (
                <span>Insufficient Cash ({formatCurrency(selectedNode.cashCost)})</span>
              ) : (
                <>
                  <FlaskConical className="w-4 h-4" aria-hidden="true" />
                  <span>Research Technology</span>
                </>
              )}
            </button>
          </section>

          {/* R&D Lab Grants */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-3.5">
            <div>
              <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span>R&D Lab Grants</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Invest corporate cash into lab sprints for immediate Research Points and XP
              </p>
            </div>

            <div className="space-y-2.5">
              {RESEARCH_GRANTS.map((grant) => {
                const canFund = state.cash + 1e-6 >= grant.cashCost;
                return (
                  <div
                    key={grant.id}
                    className="rounded-lg bg-[#0A1222] border border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">
                        {grant.name} · <span className="font-mono-num text-blue-400">+{grant.rpGain} RP</span>
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {grant.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid={`grant-fund-${grant.id}`}
                      disabled={!canFund}
                      onClick={() => onFundGrant(grant.id)}
                      className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                    >
                      Fund · {formatCurrency(grant.cashCost)}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>

      {/* Active Modifiers Strip */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-white">
            Active R&D Portfolio Multipliers
          </h2>
          <span className="font-mono-num text-xs text-slate-400">
            Total RP Earned: {state.research.totalResearchPointsEarned.toFixed(1)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          {activeEffectsList.map((fx) => (
            <div key={fx.label} className="rounded-lg bg-slate-900/70 p-3">
              <p className="text-slate-400 truncate">{fx.label}</p>
              <p className="font-mono-num text-sm font-bold text-white mt-0.5">{fx.value}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
