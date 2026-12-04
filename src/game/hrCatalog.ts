import type {
  CompensationPolicy,
  DepartmentId,
  EmployeeCandidate,
  ExecutiveRoleCode,
} from '../types/game';

export const MAX_EMPLOYEES = 30;
export const MAX_EMPLOYEE_RANK = 5;
export const MAX_EMPLOYEE_TRAINING = 10;
export const HR_TICK_SECONDS = 10;
export const REVIEW_COOLDOWN_MS = 20_000;

export const RANK_TITLES: readonly string[] = [
  'Associate',
  'Senior',
  'Lead',
  'Director',
  'VP / Chief',
];

export interface DepartmentDefinition {
  id: DepartmentId;
  name: string;
  effectSummary: string;
  defaultRoleTitle: string;
}

export const DEPARTMENTS: readonly DepartmentDefinition[] = [
  {
    id: 'executive',
    name: 'Executive Management',
    effectSummary: 'C-Suite leadership multiplying empire revenue, cost discipline, tax strategy, and morale stability.',
    defaultRoleTitle: 'Chief Officer',
  },
  {
    id: 'finance',
    name: 'Finance',
    effectSummary: 'Reduces effective corporate tax burden and boosts Treasury bank interest yields.',
    defaultRoleTitle: 'Financial Controller',
  },
  {
    id: 'operations',
    name: 'Operations',
    effectSummary: 'Increases gross business revenue; assign directly to a business for an even larger local boost.',
    defaultRoleTitle: 'Operations Supervisor',
  },
  {
    id: 'technology',
    name: 'Technology',
    effectSummary: 'Automates workflows to cut operating expenses across all active businesses.',
    defaultRoleTitle: 'Systems Architect',
  },
  {
    id: 'marketing',
    name: 'Marketing',
    effectSummary: 'Drives customer demand and lifts gross revenue across all industries.',
    defaultRoleTitle: 'Brand Growth Strategist',
  },
  {
    id: 'sales',
    name: 'Sales',
    effectSummary: 'Improves deal conversion (+business revenue) and boosts manual click income.',
    defaultRoleTitle: 'Revenue Executive',
  },
  {
    id: 'research',
    name: 'Research & Development',
    effectSummary: 'Elevates empire-wide productivity and advances process innovation.',
    defaultRoleTitle: 'Principal Researcher',
  },
] as const;

export const COMPENSATION_POLICIES: Record<
  CompensationPolicy,
  {
    label: string;
    salaryMultiplier: number;
    moraleDeltaPerCycle: number;
    description: string;
  }
> = {
  lean: {
    label: 'Lean Cost Control',
    salaryMultiplier: 0.85,
    moraleDeltaPerCycle: -0.6,
    description: '-15% payroll cost, but employee morale gradually declines (-0.6 / 10s).',
  },
  standard: {
    label: 'Market Standard',
    salaryMultiplier: 1.0,
    moraleDeltaPerCycle: 0.1,
    description: '100% standard payroll with steady baseline morale (+0.1 / 10s).',
  },
  generous: {
    label: 'Generous Benefits',
    salaryMultiplier: 1.2,
    moraleDeltaPerCycle: 0.8,
    description: '+20% payroll investment to actively lift morale (+0.8 / 10s) and productivity.',
  },
};

export interface ExecutiveBlueprint {
  code: ExecutiveRoleCode;
  id: string;
  name: string;
  roleTitle: string;
  skill: number;
  experience: number;
  baseSalaryPerSec: number;
  hireCost: number;
  summary: string;
}

export const EXECUTIVE_CANDIDATES: readonly ExecutiveBlueprint[] = [
  {
    code: 'CEO',
    id: 'exec_ceo',
    name: 'Victoria Sterling',
    roleTitle: 'Chief Executive Officer (CEO)',
    skill: 84,
    experience: 14,
    baseSalaryPerSec: 18,
    hireCost: 4_500,
    summary: 'Boosts global business revenue and stabilizes company-wide morale.',
  },
  {
    code: 'CFO',
    id: 'exec_cfo',
    name: 'Marcus Chen',
    roleTitle: 'Chief Financial Officer (CFO)',
    skill: 82,
    experience: 12,
    baseSalaryPerSec: 14,
    hireCost: 3_600,
    summary: 'Reduces effective corporate taxes and increases Treasury interest yields.',
  },
  {
    code: 'COO',
    id: 'exec_coo',
    name: 'Amara Osei',
    roleTitle: 'Chief Operating Officer (COO)',
    skill: 80,
    experience: 11,
    baseSalaryPerSec: 13,
    hireCost: 3_200,
    summary: 'Streamlines empire operations to raise gross revenue across all units.',
  },
  {
    code: 'CTO',
    id: 'exec_cto',
    name: 'Soren Lindstrom',
    roleTitle: 'Chief Technology Officer (CTO)',
    skill: 85,
    experience: 13,
    baseSalaryPerSec: 15,
    hireCost: 3_800,
    summary: 'Deploys automation across businesses to lower operating expenses.',
  },
  {
    code: 'CMO',
    id: 'exec_cmo',
    name: 'Camille Laurent',
    roleTitle: 'Chief Marketing Officer (CMO)',
    skill: 79,
    experience: 10,
    baseSalaryPerSec: 12,
    hireCost: 2_800,
    summary: 'Expands brand reach to lift revenue and sales deal performance.',
  },
];

const SPECIALIST_POOL: readonly {
  name: string;
  department: Exclude<DepartmentId, 'executive'>;
  roleTitle: string;
  rank: number;
  skill: number;
  experience: number;
  baseSalaryPerSec: number;
  hireCost: number;
  summary: string;
}[] = [
  {
    name: 'Elena Vance',
    department: 'operations',
    roleTitle: 'Operations Coordinator',
    rank: 1,
    skill: 52,
    experience: 3,
    baseSalaryPerSec: 0.45,
    hireCost: 120,
    summary: 'Improves daily unit throughput; assign to any business for a direct revenue lift.',
  },
  {
    name: 'Noah Patel',
    department: 'sales',
    roleTitle: 'Account Executive',
    rank: 1,
    skill: 54,
    experience: 3,
    baseSalaryPerSec: 0.5,
    hireCost: 140,
    summary: 'Boosts business revenue and adds manual deal click synergy.',
  },
  {
    name: 'Hannah Park',
    department: 'finance',
    roleTitle: 'Treasury Analyst',
    rank: 2,
    skill: 60,
    experience: 5,
    baseSalaryPerSec: 1.4,
    hireCost: 380,
    summary: 'Optimizes tax deductions and increases Treasury deposit returns.',
  },
  {
    name: 'Liam Kowalski',
    department: 'technology',
    roleTitle: 'Automation Engineer',
    rank: 2,
    skill: 62,
    experience: 5,
    baseSalaryPerSec: 1.6,
    hireCost: 420,
    summary: 'Cuts business operating costs through automated maintenance.',
  },
  {
    name: 'Sofia Alverez',
    department: 'marketing',
    roleTitle: 'Growth Strategist',
    rank: 2,
    skill: 58,
    experience: 4,
    baseSalaryPerSec: 1.2,
    hireCost: 320,
    summary: 'Strengthens demand capture across active businesses.',
  },
  {
    name: 'Dr. Kenji Sato',
    department: 'research',
    roleTitle: 'Process Researcher',
    rank: 2,
    skill: 66,
    experience: 6,
    baseSalaryPerSec: 2.1,
    hireCost: 560,
    summary: 'Researches operational efficiencies that raise total empire productivity.',
  },
  {
    name: 'Rachel Brooks',
    department: 'operations',
    roleTitle: 'Regional Production Lead',
    rank: 3,
    skill: 71,
    experience: 8,
    baseSalaryPerSec: 4.5,
    hireCost: 1_200,
    summary: 'High-impact operations leader suited for scaling multi-unit enterprises.',
  },
  {
    name: 'David Mensah',
    department: 'technology',
    roleTitle: 'Principal Cloud Architect',
    rank: 3,
    skill: 74,
    experience: 9,
    baseSalaryPerSec: 5.5,
    hireCost: 1_500,
    summary: 'Substantially trims overhead costs across energy, tech, and manufacturing.',
  },
  {
    name: 'Chloe Bennett',
    department: 'sales',
    roleTitle: 'Enterprise Sales Director',
    rank: 3,
    skill: 72,
    experience: 8,
    baseSalaryPerSec: 4.8,
    hireCost: 1_350,
    summary: 'Drives high-value enterprise contracts and boosts click synergy.',
  },
  {
    name: 'Tariq Hassan',
    department: 'finance',
    roleTitle: 'Senior Tax Strategist',
    rank: 3,
    skill: 73,
    experience: 8,
    baseSalaryPerSec: 5.0,
    hireCost: 1_400,
    summary: 'Delivers meaningful corporate tax relief and treasury optimization.',
  },
  {
    name: 'Grace Kim',
    department: 'marketing',
    roleTitle: 'Brand VP',
    rank: 4,
    skill: 78,
    experience: 10,
    baseSalaryPerSec: 8.5,
    hireCost: 2_400,
    summary: 'Expands brand dominance across all consumer and enterprise verticals.',
  },
  {
    name: 'Dr. Lukas Weber',
    department: 'research',
    roleTitle: 'Chief Scientist',
    rank: 4,
    skill: 81,
    experience: 12,
    baseSalaryPerSec: 9.5,
    hireCost: 2_600,
    summary: 'Unlocks top-tier research productivity multipliers for the entire corporation.',
  },
];

export function generateCandidatePool(seed: number): EmployeeCandidate[] {
  const execs: EmployeeCandidate[] = EXECUTIVE_CANDIDATES.map((ex) => ({
    id: ex.id,
    name: ex.name,
    roleTitle: ex.roleTitle,
    department: 'executive',
    isExecutive: true,
    executiveCode: ex.code,
    rank: 5,
    skill: ex.skill,
    experience: ex.experience,
    baseSalaryPerSec: ex.baseSalaryPerSec,
    initialMorale: 80,
    hireCost: ex.hireCost,
    summary: ex.summary,
  }));

  // Pick 6 deterministic specialists rotated by seed so all departments stay represented
  const rotated: EmployeeCandidate[] = [];
  const count = 6;
  for (let i = 0; i < count; i++) {
    const idx = (seed * 3 + i * 2) % SPECIALIST_POOL.length;
    const item = SPECIALIST_POOL[idx];
    const variance = ((seed + i) % 5) - 2; // -2..+2
    rotated.push({
      id: `cand_${seed}_${i}_${item.department}`,
      name: item.name,
      roleTitle: item.roleTitle,
      department: item.department,
      isExecutive: false,
      rank: item.rank,
      skill: Math.min(95, Math.max(40, item.skill + variance * 2)),
      experience: Math.max(1, item.experience + (variance > 0 ? 1 : 0)),
      baseSalaryPerSec: item.baseSalaryPerSec,
      initialMorale: 75,
      hireCost: item.hireCost,
      summary: item.summary,
    });
  }

  return [...execs, ...rotated];
}

export function getDepartmentById(id: DepartmentId): DepartmentDefinition {
  return DEPARTMENTS.find((d) => d.id === id) ?? DEPARTMENTS[0];
}
