import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Award,
  Briefcase,
  ClipboardCheck,
  GraduationCap,
  Percent,
  RefreshCw,
  ShieldCheck,
  Smile,
  TrendingUp,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { ALL_BUSINESSES } from '../game/catalog';
import {
  calculateEmployeePromotionCost,
  calculateEmployeeReviewBonusCost,
  calculateEmployeeTrainingCost,
} from '../game/engine';
import {
  calculateEmployeeEffectiveSalaryPerSec,
  calculateEmployeeProductivity,
  calculateHRModifiers,
  calculateNetCashFlowPerSec,
  formatCurrency,
  formatRate,
} from '../game/formulas';
import {
  COMPENSATION_POLICIES,
  DEPARTMENTS,
  EXECUTIVE_CANDIDATES,
  MAX_EMPLOYEES,
  MAX_EMPLOYEE_RANK,
  MAX_EMPLOYEE_TRAINING,
  RANK_TITLES,
  getDepartmentById,
} from '../game/hrCatalog';
import type {
  CompensationPolicy,
  DepartmentId,
  EmployeeRecord,
  GameState,
} from '../types/game';
import { ManagersView } from './ManagersView';
import {
  ConfirmDialog,
  EmptyState,
  HoldToBuyButton,
  MetricCard,
  NumberDisplay,
  PageHeader,
  SectionCard,
  StatusBadge,
} from './ui';

interface EmployeesViewProps {
  state: GameState;
  onHireEmployee: (candidateId: string) => void;
  onFireEmployee: (employeeId: string) => void;
  onPromoteEmployee: (employeeId: string) => void;
  onTrainEmployee: (employeeId: string) => boolean | void;
  onAssignEmployee: (employeeId: string, businessId: string | null) => void;
  onTransferDepartment: (employeeId: string, department: DepartmentId) => void;
  onReviewEmployee: (employeeId: string, grantRaise: boolean) => void;
  onSetPolicy: (policy: CompensationPolicy) => void;
  onRefreshCandidates: () => void;
  onHireManager: (managerId: string) => void;
}

type EmployeeSubTab = 'roster' | 'recruit' | 'managers' | 'policy';

const SUB_TABS: readonly { id: EmployeeSubTab; label: string }[] = [
  { id: 'roster', label: 'Workforce' },
  { id: 'recruit', label: 'Recruit' },
  { id: 'managers', label: 'Unit Managers' },
  { id: 'policy', label: 'Departments & Policy' },
];

export function EmployeesView({
  state,
  onHireEmployee,
  onFireEmployee,
  onPromoteEmployee,
  onTrainEmployee,
  onAssignEmployee,
  onTransferDepartment,
  onReviewEmployee,
  onSetPolicy,
  onRefreshCandidates,
  onHireManager,
}: EmployeesViewProps) {
  const [subTab, setSubTab] = useState<EmployeeSubTab>('roster');
  const [deptFilter, setDeptFilter] = useState<DepartmentId | 'all'>('all');
  const [pendingFireEmployee, setPendingFireEmployee] = useState<EmployeeRecord | null>(null);

  const hrMods = calculateHRModifiers(state);
  const netCashFlow = calculateNetCashFlowPerSec(state);
  const ownedBusinesses = useMemo(
    () => ALL_BUSINESSES.filter((b) => (state.businesses[b.id]?.owned ?? 0) > 0),
    [state.businesses]
  );

  const filteredEmployees = useMemo(
    () =>
      deptFilter === 'all'
        ? state.hr.employees
        : state.hr.employees.filter((e) => e.department === deptFilter),
    [state.hr.employees, deptFilter]
  );

  const execCandidates = useMemo(
    () => state.hr.candidates.filter((c) => c.isExecutive),
    [state.hr.candidates]
  );
  const specialistCandidates = useMemo(
    () => state.hr.candidates.filter((c) => !c.isExecutive),
    [state.hr.candidates]
  );

  const moraleStatus =
    hrMods.headcount === 0
      ? 'No Staff'
      : hrMods.averageMorale >= 75
        ? 'High'
        : hrMods.averageMorale >= 45
          ? 'Steady'
          : 'Low';

  return (
    <div className="space-y-5 sm:space-y-6 animate-view-enter">
      {/* Header & Sub-navigation */}
      <PageHeader
        title="Employees & Management"
        subtitle="C-Suite executives, departmental specialists, training, payroll policies, and unit managers"
        actions={
          <div
            role="tablist"
            aria-label="Employee sections"
            className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] overflow-x-auto max-w-full"
          >
            {SUB_TABS.map((t) => {
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`employees-tab-${t.id}`}
                  onClick={() => setSubTab(t.id)}
                  className={`min-h-[36px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--accent-blue)] text-[#041322]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        }
      />

      {/* Workforce KPI Summary */}
      <section aria-label="Workforce Metrics" className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <MetricCard
          label="Workforce"
          value={
            <span data-testid="hr-headcount">
              {hrMods.headcount} / {MAX_EMPLOYEES}
            </span>
          }
          detail={`${hrMods.executiveCount} / 5 C-Suite seats`}
          tone="neutral"
          icon={<Users className="w-4 h-4" />}
        />

        <MetricCard
          label="Payroll / sec"
          value={
            <span data-testid="hr-payroll">
              {hrMods.payrollPerSec > 0 ? `-${formatRate(hrMods.payrollPerSec)}` : '$0.00/s'}
            </span>
          }
          detail={`Policy: ${COMPENSATION_POLICIES[state.hr.policy].label}`}
          tone={hrMods.payrollPerSec > 0 ? 'negative' : 'neutral'}
          icon={<Wallet className="w-4 h-4" />}
        />

        <MetricCard
          label="Avg. Morale"
          value={
            <span data-testid="hr-morale">
              {hrMods.headcount === 0
                ? '—'
                : `${hrMods.averageMorale.toFixed(0)}% · ${moraleStatus}`}
            </span>
          }
          detail={hrMods.headcount === 0 ? 'No staff assigned' : 'Governs retention & output'}
          tone="gold"
          icon={<Smile className="w-4 h-4" />}
        />

        <MetricCard
          label="Revenue Lift"
          value={
            <span data-testid="hr-revenue-boost">
              +{((hrMods.globalRevenueMultiplier - 1) * 100).toFixed(1)}%
            </span>
          }
          detail="Global HR output bonus"
          tone="emerald"
          icon={<TrendingUp className="w-4 h-4" />}
        />

        <MetricCard
          label="Cost / Tax Savings"
          value={
            <span className="text-sm sm:text-base flex flex-wrap items-baseline gap-x-2">
              <span className="text-[var(--accent-blue)]">
                -{(hrMods.operatingCostReduction * 100).toFixed(1)}% Cost
              </span>
              <span className="text-[var(--accent-gold)]">
                -{(hrMods.taxRateReduction * 100).toFixed(1)}% Tax
              </span>
            </span>
          }
          detail="Finance & Operations relief"
          tone="blue"
          icon={<Percent className="w-4 h-4" />}
          className="col-span-2 lg:col-span-1"
        />
      </section>

      {/* WORKFORCE ROSTER TAB */}
      {subTab === 'roster' && (
        <div className="space-y-5 sm:space-y-6">
          {/* Executive C-Suite Seats Strip */}
          <SectionCard
            title="Executive Board (C-Suite)"
            description="C-Suite leadership provides empire-wide operating leverage"
            action={
              <button
                type="button"
                onClick={() => setSubTab('recruit')}
                className="text-xs font-semibold text-[var(--accent-blue)] hover:underline cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Recruit Executives</span>
              </button>
            }
          >
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {EXECUTIVE_CANDIDATES.map((slot) => {
                const holder = state.hr.employees.find(
                  (e) => e.isExecutive && e.executiveCode === slot.code
                );
                return (
                  <div
                    key={slot.code}
                    data-testid={`exec-seat-${slot.code}`}
                    className={`rounded-xl border px-3 py-2.5 space-y-0.5 ${
                      holder
                        ? 'border-[#D6AD55]/35 bg-[#D6AD55]/10'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)]'
                    }`}
                  >
                    <p className="font-mono-num text-xs font-bold text-[var(--accent-gold)]">
                      {slot.code}
                    </p>
                    <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {holder ? holder.name : 'Vacant'}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate font-mono-num">
                      {holder
                        ? `Skill ${holder.skill} · ${holder.morale.toFixed(0)}% morale`
                        : formatCurrency(slot.hireCost)}
                    </p>
                  </div>
                );
              })}
            </div>
          </SectionCard>

          {/* Department Filter + Employee Roster */}
          <SectionCard
            title="Active Roster"
            action={
              <div
                role="tablist"
                aria-label="Filter employees by department"
                className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-x-auto max-w-full"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={deptFilter === 'all'}
                  onClick={() => setDeptFilter('all')}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    deptFilter === 'all'
                      ? 'bg-[var(--accent-blue)] text-[#041322]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  All ({state.hr.employees.length})
                </button>
                {DEPARTMENTS.map((dept) => (
                  <button
                    key={dept.id}
                    type="button"
                    role="tab"
                    aria-selected={deptFilter === dept.id}
                    onClick={() => setDeptFilter(dept.id)}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      deptFilter === dept.id
                        ? 'bg-[var(--accent-blue)] text-[#041322]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {dept.name.split(' ')[0]} ({hrMods.departmentCounts[dept.id] ?? 0})
                  </button>
                ))}
              </div>
            }
          >
            {filteredEmployees.length === 0 ? (
              <EmptyState
                title={
                  state.hr.employees.length === 0
                    ? 'No corporate employees hired yet'
                    : 'No employees in this department'
                }
                description="Recruit C-Suite executives and department specialists to boost revenue, cut expenses, lower taxes, and assign talent directly to businesses."
                icon={<Users className="w-6 h-6" />}
                action={
                  <button
                    type="button"
                    data-testid="goto-recruit-btn"
                    onClick={() => setSubTab('recruit')}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--accent-emerald)] hover:brightness-105 text-[#05121B] text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <UserPlus className="w-4 h-4" aria-hidden="true" />
                    <span>Browse Talent Pool</span>
                  </button>
                }
              />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {filteredEmployees.map((emp) => {
                  const dept = getDepartmentById(emp.department);
                  const prod = calculateEmployeeProductivity(emp);
                  const salary = calculateEmployeeEffectiveSalaryPerSec(emp, state);
                  const promoCost = calculateEmployeePromotionCost(emp);
                  const trainCost = calculateEmployeeTrainingCost(emp);
                  const reviewBonusCost = calculateEmployeeReviewBonusCost(emp);
                  const rankLabel = RANK_TITLES[Math.max(0, emp.rank - 1)] ?? 'Associate';
                  const canPromote =
                    emp.rank < MAX_EMPLOYEE_RANK && state.cash + 1e-6 >= promoCost;
                  const canTrain =
                    emp.trainingLevel < MAX_EMPLOYEE_TRAINING && state.cash + 1e-6 >= trainCost;
                  const canRaise = state.cash + 1e-6 >= reviewBonusCost;

                  return (
                    <article
                      key={emp.id}
                      data-testid={`employee-row-${emp.id}`}
                      className="py-5 first:pt-1 last:pb-1 space-y-4"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                              {emp.name}
                            </h3>
                            <span className="text-xs font-medium text-[var(--accent-gold)]">
                              {emp.roleTitle}
                            </span>
                            <span className="text-xs text-[var(--text-secondary)]">
                              {dept.name} · Rank {emp.rank} ({rankLabel})
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)] font-mono-num pt-1">
                            <span>Skill {emp.skill}/100</span>
                            <span aria-hidden="true">·</span>
                            <span>Exp {emp.experience.toFixed(1)}y</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                emp.morale >= 70
                                  ? 'text-[var(--status-positive)]'
                                  : emp.morale >= 40
                                    ? 'text-[var(--status-warning)]'
                                    : 'text-[var(--status-negative)]'
                              }
                            >
                              Morale {emp.morale.toFixed(0)}%
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-[var(--accent-blue)]">
                              Prod {prod.toFixed(2)}x
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Training {emp.trainingLevel}/{MAX_EMPLOYEE_TRAINING}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Review {emp.reviewScore}/100</span>
                          </div>
                        </div>

                        <div className="text-left lg:text-right shrink-0">
                          <p className="text-xs text-[var(--text-secondary)]">Effective Salary</p>
                          <p className="font-mono-num text-sm font-bold text-[var(--status-negative)]">
                            -<NumberDisplay value={salary} kind="rate" inspectable />
                          </p>
                        </div>
                      </div>

                      {/* Assignment, Transfer & Career Actions */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
                        <div className="lg:col-span-3">
                          <label htmlFor={`assign-${emp.id}`} className="sr-only">
                            Assign {emp.name} to business
                          </label>
                          <select
                            id={`assign-${emp.id}`}
                            data-testid={`employee-assign-${emp.id}`}
                            value={emp.assignedBusinessId ?? ''}
                            onChange={(e) =>
                              onAssignEmployee(emp.id, e.target.value ? e.target.value : null)
                            }
                            className="w-full min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-blue)]"
                          >
                            <option value="">Assignment: HQ (Global Dept)</option>
                            {ownedBusinesses.map((biz) => (
                              <option key={biz.id} value={biz.id}>
                                Assigned: {biz.name} (+{Math.round(prod * 20)}%)
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="lg:col-span-3">
                          <label htmlFor={`transfer-${emp.id}`} className="sr-only">
                            Transfer {emp.name} department
                          </label>
                          <select
                            id={`transfer-${emp.id}`}
                            data-testid={`employee-transfer-${emp.id}`}
                            disabled={emp.isExecutive}
                            value={emp.department}
                            onChange={(e) =>
                              onTransferDepartment(emp.id, e.target.value as DepartmentId)
                            }
                            className="w-full min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] disabled:opacity-50 px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-blue)]"
                          >
                            {DEPARTMENTS.filter((d) =>
                              emp.isExecutive ? d.id === 'executive' : d.id !== 'executive'
                            ).map((d) => (
                              <option key={d.id} value={d.id}>
                                Dept: {d.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center gap-2">
                          <HoldToBuyButton
                            data-testid={`employee-train-${emp.id}`}
                            indicatorTone="blue"
                            disabled={!canTrain}
                            onPurchase={() => onTrainEmployee(emp.id)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--surface-elevated)] disabled:opacity-45 text-xs font-semibold text-[#6EC2F7] transition-colors cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <GraduationCap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {emp.trainingLevel >= MAX_EMPLOYEE_TRAINING
                                ? 'Max Trained'
                                : `Train · ${formatCurrency(trainCost)}`}
                            </span>
                          </HoldToBuyButton>

                          <button
                            type="button"
                            data-testid={`employee-promote-${emp.id}`}
                            disabled={!canPromote}
                            onClick={() => onPromoteEmployee(emp.id)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--surface-elevated)] disabled:opacity-45 text-xs font-semibold text-[#E5C478] transition-colors cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {emp.rank >= MAX_EMPLOYEE_RANK
                                ? 'Max Rank'
                                : `Promote · ${formatCurrency(promoCost)}`}
                            </span>
                          </button>

                          <button
                            type="button"
                            data-testid={`employee-review-coach-${emp.id}`}
                            onClick={() => onReviewEmployee(emp.id, false)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Coach Review</span>
                          </button>

                          <button
                            type="button"
                            data-testid={`employee-review-raise-${emp.id}`}
                            disabled={!canRaise}
                            onClick={() => onReviewEmployee(emp.id, true)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#24C78A]/30 bg-[#24C78A]/12 hover:bg-[#24C78A]/20 disabled:opacity-45 text-xs font-semibold text-[#4CE0A8] transition-colors cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Bonus · {formatCurrency(reviewBonusCost)}</span>
                          </button>

                          <button
                            type="button"
                            data-testid={`employee-fire-${emp.id}`}
                            onClick={() => setPendingFireEmployee(emp)}
                            aria-label={`Fire ${emp.name}`}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#F16B75]/35 bg-[#F16B75]/12 hover:bg-[#F16B75]/20 text-xs font-semibold text-[#F68D95] transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <UserMinus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Fire</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* RECRUITMENT TAB */}
      {subTab === 'recruit' && (
        <div className="space-y-5 sm:space-y-6">
          {/* Executive Candidates */}
          <SectionCard
            title="Executive Leadership Search"
            description="Each C-Suite seat provides specialized empire-wide leverage. One executive per title."
          >
            {execCandidates.length === 0 ? (
              <StatusBadge
                label="All five C-Suite executive seats are filled"
                tone="positive"
                icon={<ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {execCandidates.map((cand) => {
                  const canAfford = state.cash + 1e-6 >= cand.hireCost;
                  return (
                    <article
                      key={cand.id}
                      data-testid={`candidate-card-${cand.id}`}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-mono-num font-bold text-[var(--accent-gold)]">
                              {cand.executiveCode} · Executive Management
                            </p>
                            <h3 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                              {cand.name}
                            </h3>
                            <p className="text-xs text-[var(--text-secondary)]">{cand.roleTitle}</p>
                          </div>
                          <span className="font-mono-num text-xs text-[var(--status-negative)] whitespace-nowrap">
                            -{formatRate(cand.baseSalaryPerSec)}
                          </span>
                        </div>

                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          {cand.summary}
                        </p>
                        <p className="text-xs font-mono-num text-[var(--text-secondary)]">
                          Skill {cand.skill} · {cand.experience} yrs exp · {cand.initialMorale}%
                          morale
                        </p>
                      </div>

                      <button
                        type="button"
                        data-testid={`hire-candidate-${cand.id}`}
                        disabled={!canAfford}
                        onClick={() => onHireEmployee(cand.id)}
                        className="w-full min-h-[42px] py-2 px-4 rounded-lg bg-[var(--accent-gold)] hover:brightness-105 disabled:bg-[var(--surface-card)] disabled:text-[var(--text-secondary)]/60 disabled:border disabled:border-[var(--border-subtle)] text-[#080F20] text-xs font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                      >
                        <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          Hire {cand.executiveCode} · {formatCurrency(cand.hireCost)}
                        </span>
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </SectionCard>

          {/* Specialist Candidates */}
          <SectionCard
            title="Department Specialists"
            description="Hire specialists for HQ departments or assign them directly to top-performing businesses"
            action={
              <button
                type="button"
                data-testid="refresh-candidates-btn"
                onClick={onRefreshCandidates}
                className="min-h-[38px] px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Refresh Pool</span>
              </button>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {specialistCandidates.map((cand) => {
                const dept = getDepartmentById(cand.department);
                const canAfford = state.cash + 1e-6 >= cand.hireCost;
                return (
                  <article
                    key={cand.id}
                    data-testid={`candidate-card-${cand.id}`}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[var(--accent-blue)]">
                            {dept.name} · Rank {cand.rank}
                          </p>
                          <h3 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                            {cand.name}
                          </h3>
                          <p className="text-xs text-[var(--text-secondary)]">{cand.roleTitle}</p>
                        </div>
                        <span className="font-mono-num text-xs text-[var(--status-negative)] whitespace-nowrap">
                          -{formatRate(cand.baseSalaryPerSec)}
                        </span>
                      </div>

                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {cand.summary}
                      </p>
                      <p className="text-xs font-mono-num text-[var(--text-secondary)]">
                        Skill {cand.skill} · {cand.experience} yrs exp · {cand.initialMorale}%
                        morale
                      </p>
                    </div>

                    <button
                      type="button"
                      data-testid={`hire-candidate-${cand.id}`}
                      disabled={!canAfford}
                      onClick={() => onHireEmployee(cand.id)}
                      className="w-full min-h-[42px] py-2 px-4 rounded-lg bg-[var(--accent-emerald)] hover:brightness-105 disabled:bg-[var(--surface-card)] disabled:text-[var(--text-secondary)]/60 disabled:border disabled:border-[var(--border-subtle)] text-[#05121B] text-xs font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                    >
                      <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Hire · {formatCurrency(cand.hireCost)}</span>
                    </button>
                  </article>
                );
              })}
            </div>
          </SectionCard>
        </div>
      )}

      {/* ORIGINAL 9 BUSINESS MANAGERS TAB */}
      {subTab === 'managers' && (
        <ManagersView state={state} onHireManager={onHireManager} />
      )}

      {/* DEPARTMENTS & COMPENSATION POLICY TAB */}
      {subTab === 'policy' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
          {/* Compensation Policy */}
          <SectionCard
            title="Compensation & Morale Policy"
            description="Salary levels govern payroll expense and employee morale trajectory every 10s. Missing payroll reduces morale."
            className="lg:col-span-5"
            contentClassName="space-y-4"
          >
            <div className="space-y-2.5">
              {(['lean', 'standard', 'generous'] as const).map((policyId) => {
                const cfg = COMPENSATION_POLICIES[policyId];
                const active = state.hr.policy === policyId;
                return (
                  <button
                    key={policyId}
                    type="button"
                    data-testid={`hr-policy-${policyId}`}
                    aria-pressed={active}
                    onClick={() => onSetPolicy(policyId)}
                    className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer space-y-1 ${
                      active
                        ? 'border-[var(--accent-blue)] bg-[#38A9F4]/12'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--surface-elevated)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[var(--text-primary)]">
                        {cfg.label}
                      </span>
                      <span className="font-mono-num text-xs text-[var(--accent-gold)]">
                        {(cfg.salaryMultiplier * 100).toFixed(0)}% Salary
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{cfg.description}</p>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Current Payroll Rate</span>
                <span className="font-mono-num text-[var(--status-negative)] font-semibold">
                  -{formatRate(hrMods.payrollPerSec)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Total Payroll Paid</span>
                <span className="font-mono-num text-[var(--text-primary)]">
                  <NumberDisplay value={state.hr.totalPayrollPaid} inspectable />
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Net Cash Flow After Payroll</span>
                <span
                  className={`font-mono-num font-semibold ${
                    netCashFlow >= 0
                      ? 'text-[var(--status-positive)]'
                      : 'text-[var(--status-negative)]'
                  }`}
                >
                  <NumberDisplay value={netCashFlow} kind="rate" inspectable />
                </span>
              </div>
            </div>
          </SectionCard>

          {/* Department Impact Breakdown */}
          <SectionCard
            title="Department Breakdown"
            action={
              <span className="inline-flex items-center gap-1.5 font-mono-num text-xs text-[var(--text-secondary)]">
                <Briefcase className="w-4 h-4 text-[var(--accent-blue)]" aria-hidden="true" />
                <span>7 Corporate Divisions</span>
              </span>
            }
            className="lg:col-span-7"
          >
            <div className="divide-y divide-[var(--border-subtle)]">
              {DEPARTMENTS.map((dept) => {
                const count = hrMods.departmentCounts[dept.id] ?? 0;
                return (
                  <div key={dept.id} className="py-3.5 first:pt-1 last:pb-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[var(--text-primary)]">
                        {dept.name}
                      </span>
                      <span className="font-mono-num text-xs text-[var(--accent-blue)]">
                        {count} {count === 1 ? 'member' : 'members'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{dept.effectSummary}</p>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        </div>
      )}

      {/* Confirmation Dialog for Terminating Employee */}
      {pendingFireEmployee && (
        <ConfirmDialog
          title={`Release ${pendingFireEmployee.name}?`}
          titleId="fire-employee-dialog-title"
          subtitle={`${pendingFireEmployee.roleTitle} · ${getDepartmentById(pendingFireEmployee.department).name}`}
          icon={
            <div className="w-10 h-10 rounded-xl border border-[#F16B75]/35 bg-[#F16B75]/15 flex items-center justify-center text-[#F68D95]">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
          }
          accentBorderClass="border-[#F16B75]/40"
          onClose={() => setPendingFireEmployee(null)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setPendingFireEmployee(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-fire-employee-btn"
                onClick={() => {
                  onFireEmployee(pendingFireEmployee.id);
                  setPendingFireEmployee(null);
                }}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#F16B75] hover:brightness-110 text-[#080F20] text-xs font-bold cursor-pointer transition-all"
              >
                Confirm Release
              </button>
            </>
          }
        >
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Releasing this employee removes their departmental contribution and any assigned business
            productivity bonus immediately.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
