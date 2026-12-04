import { useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Award,
  Briefcase,
  ClipboardCheck,
  GraduationCap,
  RefreshCw,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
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
  GameState,
} from '../types/game';
import { ManagersView } from './ManagersView';

interface EmployeesViewProps {
  state: GameState;
  onHireEmployee: (candidateId: string) => void;
  onFireEmployee: (employeeId: string) => void;
  onPromoteEmployee: (employeeId: string) => void;
  onTrainEmployee: (employeeId: string) => void;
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
    <div className="space-y-6">
      {/* Header & Sub-navigation */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Employees & Management</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            C-Suite executives, departmental specialists, training, payroll policies, and business managers
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Employee sections"
          className="flex items-center gap-1 p-1 rounded-xl bg-[#0F192D] border border-slate-800/80 overflow-x-auto max-w-full"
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
                className={`px-3 sm:px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Workforce KPI Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Workforce</p>
          <p data-testid="hr-headcount" className="font-mono-num text-lg sm:text-xl font-bold text-white mt-1">
            {hrMods.headcount} / {MAX_EMPLOYEES}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Payroll / sec</p>
          <p
            data-testid="hr-payroll"
            className={`font-mono-num text-lg sm:text-xl font-bold mt-1 ${
              hrMods.payrollPerSec > 0 ? 'text-rose-400' : 'text-slate-200'
            }`}
          >
            {hrMods.payrollPerSec > 0 ? `-${formatRate(hrMods.payrollPerSec)}` : '$0.00/s'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Avg. Morale</p>
          <p data-testid="hr-morale" className="font-mono-num text-lg sm:text-xl font-bold text-amber-400 mt-1">
            {hrMods.headcount === 0 ? '—' : `${hrMods.averageMorale.toFixed(0)}% · ${moraleStatus}`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Revenue Lift</p>
          <p data-testid="hr-revenue-boost" className="font-mono-num text-lg sm:text-xl font-bold text-emerald-400 mt-1">
            +{((hrMods.globalRevenueMultiplier - 1) * 100).toFixed(1)}%
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Cost / Tax Savings</p>
          <div className="font-mono-num text-sm font-bold text-blue-400 mt-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span>-{(hrMods.operatingCostReduction * 100).toFixed(1)}% Cost</span>
            <span className="text-amber-400">-{(hrMods.taxRateReduction * 100).toFixed(1)}% Tax</span>
          </div>
        </div>
      </section>

      {/* WORKFORCE ROSTER TAB */}
      {subTab === 'roster' && (
        <div className="space-y-6">
          {/* Executive C-Suite Seats Strip */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span>Executive Board (C-Suite)</span>
              </h2>
              <button
                type="button"
                onClick={() => setSubTab('recruit')}
                className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer whitespace-nowrap"
              >
                Recruit Executives →
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {EXECUTIVE_CANDIDATES.map((slot) => {
                const holder = state.hr.employees.find(
                  (e) => e.isExecutive && e.executiveCode === slot.code
                );
                return (
                  <div
                    key={slot.code}
                    data-testid={`exec-seat-${slot.code}`}
                    className="rounded-lg bg-slate-900/70 px-3 py-2.5 space-y-0.5"
                  >
                    <p className="font-mono-num text-xs font-bold text-amber-400">{slot.code}</p>
                    <p className="text-xs font-medium text-white truncate">
                      {holder ? holder.name : 'Vacant'}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {holder
                        ? `Skill ${holder.skill} · ${holder.morale.toFixed(0)}% morale`
                        : formatCurrency(slot.hireCost)}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Department Filter + Employee Roster */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-white">Active Roster</h2>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950/60 overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setDeptFilter('all')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    deptFilter === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  All ({state.hr.employees.length})
                </button>
                {DEPARTMENTS.map((dept) => (
                  <button
                    key={dept.id}
                    type="button"
                    onClick={() => setDeptFilter(dept.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      deptFilter === dept.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {dept.name.split(' ')[0]} ({hrMods.departmentCounts[dept.id] ?? 0})
                  </button>
                ))}
              </div>
            </div>

            {filteredEmployees.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <Users className="w-8 h-8 text-slate-600 mx-auto" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-200">
                    {state.hr.employees.length === 0
                      ? 'No corporate employees hired yet'
                      : 'No employees in this department'}
                  </p>
                  <p className="text-xs text-slate-400">
                    Recruit C-Suite executives and department specialists to boost revenue, cut expenses, lower taxes, and assign talent to businesses.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="goto-recruit-btn"
                  onClick={() => setSubTab('recruit')}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Browse Talent Pool</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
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
                            <h3 className="font-display text-base font-semibold text-white">
                              {emp.name}
                            </h3>
                            <span className="text-xs font-medium text-amber-400">
                              {emp.roleTitle}
                            </span>
                            <span className="text-xs text-slate-400">
                              {dept.name} · Rank {emp.rank} ({rankLabel})
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300 font-mono-num pt-1">
                            <span>Skill {emp.skill}/100</span>
                            <span aria-hidden="true">·</span>
                            <span>Exp {emp.experience.toFixed(1)}y</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                emp.morale >= 70
                                  ? 'text-emerald-400'
                                  : emp.morale >= 40
                                    ? 'text-amber-400'
                                    : 'text-rose-400'
                              }
                            >
                              Morale {emp.morale.toFixed(0)}%
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-blue-400">Prod {prod.toFixed(2)}x</span>
                            <span aria-hidden="true">·</span>
                            <span>Training {emp.trainingLevel}/{MAX_EMPLOYEE_TRAINING}</span>
                            <span aria-hidden="true">·</span>
                            <span>Review {emp.reviewScore}/100</span>
                          </div>
                        </div>

                        <div className="text-left lg:text-right shrink-0">
                          <p className="text-xs text-slate-400">Effective Salary</p>
                          <p className="font-mono-num text-sm font-bold text-rose-400">
                            -{formatRate(salary)}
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
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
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
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 disabled:opacity-50 px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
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
                          <button
                            type="button"
                            data-testid={`employee-train-${emp.id}`}
                            disabled={!canTrain}
                            onClick={() => onTrainEmployee(emp.id)}
                            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-xs font-semibold text-blue-300 transition-colors cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {emp.trainingLevel >= MAX_EMPLOYEE_TRAINING
                                ? 'Max Trained'
                                : `Train · ${formatCurrency(trainCost)}`}
                            </span>
                          </button>

                          <button
                            type="button"
                            data-testid={`employee-promote-${emp.id}`}
                            disabled={!canPromote}
                            onClick={() => onPromoteEmployee(emp.id)}
                            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-xs font-semibold text-amber-300 transition-colors cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5" aria-hidden="true" />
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
                            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Coach Review</span>
                          </button>

                          <button
                            type="button"
                            data-testid={`employee-review-raise-${emp.id}`}
                            disabled={!canRaise}
                            onClick={() => onReviewEmployee(emp.id, true)}
                            className="px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-45 text-xs font-semibold text-emerald-300 transition-colors cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Award className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Bonus · {formatCurrency(reviewBonusCost)}</span>
                          </button>

                          <button
                            type="button"
                            data-testid={`employee-fire-${emp.id}`}
                            onClick={() => onFireEmployee(emp.id)}
                            aria-label={`Fire ${emp.name}`}
                            className="px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-xs font-semibold text-rose-300 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Fire</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* RECRUITMENT TAB */}
      {subTab === 'recruit' && (
        <div className="space-y-6">
          {/* Executive Candidates */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Executive Leadership Search
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Each C-Suite seat provides specialized empire-wide leverage. One executive per title.
              </p>
            </div>

            {execCandidates.length === 0 ? (
              <p className="text-sm text-emerald-400">All five C-Suite executive seats are currently filled.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {execCandidates.map((cand) => {
                  const canAfford = state.cash + 1e-6 >= cand.hireCost;
                  return (
                    <article
                      key={cand.id}
                      data-testid={`candidate-card-${cand.id}`}
                      className="rounded-xl bg-slate-900/75 p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-mono-num font-bold text-amber-400">
                              {cand.executiveCode} · Executive Management
                            </p>
                            <h3 className="font-display text-base font-semibold text-white">
                              {cand.name}
                            </h3>
                            <p className="text-xs text-slate-400">{cand.roleTitle}</p>
                          </div>
                          <span className="font-mono-num text-xs text-rose-400 whitespace-nowrap">
                            -{formatRate(cand.baseSalaryPerSec)}
                          </span>
                        </div>

                        <p className="text-xs text-slate-300 leading-relaxed">{cand.summary}</p>
                        <p className="text-xs font-mono-num text-slate-400">
                          Skill {cand.skill} · {cand.experience} yrs exp · {cand.initialMorale}% morale
                        </p>
                      </div>

                      <button
                        type="button"
                        data-testid={`hire-candidate-${cand.id}`}
                        disabled={!canAfford}
                        onClick={() => onHireEmployee(cand.id)}
                        className="w-full py-2.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                      >
                        <UserPlus className="w-4 h-4" aria-hidden="true" />
                        <span>Hire {cand.executiveCode} · {formatCurrency(cand.hireCost)}</span>
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Specialist Candidates */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Department Specialists
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Hire specialists for HQ departments or assign them directly to top-performing businesses
                </p>
              </div>

              <button
                type="button"
                data-testid="refresh-candidates-btn"
                onClick={onRefreshCandidates}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Refresh Pool</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {specialistCandidates.map((cand) => {
                const dept = getDepartmentById(cand.department);
                const canAfford = state.cash + 1e-6 >= cand.hireCost;
                return (
                  <article
                    key={cand.id}
                    data-testid={`candidate-card-${cand.id}`}
                    className="rounded-xl bg-slate-900/75 p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-blue-400">
                            {dept.name} · Rank {cand.rank}
                          </p>
                          <h3 className="font-display text-base font-semibold text-white">
                            {cand.name}
                          </h3>
                          <p className="text-xs text-slate-400">{cand.roleTitle}</p>
                        </div>
                        <span className="font-mono-num text-xs text-rose-400 whitespace-nowrap">
                          -{formatRate(cand.baseSalaryPerSec)}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">{cand.summary}</p>
                      <p className="text-xs font-mono-num text-slate-400">
                        Skill {cand.skill} · {cand.experience} yrs exp · {cand.initialMorale}% morale
                      </p>
                    </div>

                    <button
                      type="button"
                      data-testid={`hire-candidate-${cand.id}`}
                      disabled={!canAfford}
                      onClick={() => onHireEmployee(cand.id)}
                      className="w-full py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                    >
                      <UserPlus className="w-4 h-4" aria-hidden="true" />
                      <span>Hire · {formatCurrency(cand.hireCost)}</span>
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ORIGINAL 9 BUSINESS MANAGERS TAB */}
      {subTab === 'managers' && (
        <ManagersView state={state} onHireManager={onHireManager} />
      )}

      {/* DEPARTMENTS & COMPENSATION POLICY TAB */}
      {subTab === 'policy' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Compensation Policy */}
          <section className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Compensation & Morale Policy
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Salary levels directly govern payroll expense and employee morale trajectory every 10s. Missing payroll when cash hits $0 reduces morale.
              </p>
            </div>

            <div className="space-y-2.5">
              {(['lean', 'standard', 'generous'] as const).map((policyId) => {
                const cfg = COMPENSATION_POLICIES[policyId];
                const active = state.hr.policy === policyId;
                return (
                  <button
                    key={policyId}
                    type="button"
                    data-testid={`hr-policy-${policyId}`}
                    onClick={() => onSetPolicy(policyId)}
                    className={`w-full text-left rounded-xl p-4 transition-colors cursor-pointer space-y-1 ${
                      active
                        ? 'bg-blue-600/20 ring-1 ring-blue-500/60'
                        : 'bg-slate-900/70 hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-white">{cfg.label}</span>
                      <span className="font-mono-num text-xs text-amber-400">
                        {(cfg.salaryMultiplier * 100).toFixed(0)}% Salary
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{cfg.description}</p>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-800/80 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Current Payroll Rate</span>
                <span className="font-mono-num text-rose-400 font-semibold">
                  -{formatRate(hrMods.payrollPerSec)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Total Payroll Paid</span>
                <span className="font-mono-num text-slate-200">
                  {formatCurrency(state.hr.totalPayrollPaid)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Net Cash Flow After Payroll</span>
                <span
                  className={`font-mono-num font-semibold ${
                    netCashFlow >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatRate(netCashFlow)}
                </span>
              </div>
            </div>
          </section>

          {/* Department Impact Breakdown */}
          <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-blue-400" aria-hidden="true" />
                <span>Department Breakdown</span>
              </h2>
              <span className="font-mono-num text-xs text-slate-400">
                7 Corporate Divisions
              </span>
            </div>

            <div className="divide-y divide-slate-800/80">
              {DEPARTMENTS.map((dept) => {
                const count = hrMods.departmentCounts[dept.id] ?? 0;
                return (
                  <div key={dept.id} className="py-3.5 first:pt-1 last:pb-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-white">{dept.name}</span>
                      <span className="font-mono-num text-xs text-blue-400">
                        {count} {count === 1 ? 'member' : 'members'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{dept.effectSummary}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
