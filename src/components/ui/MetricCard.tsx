import type { ReactNode } from 'react';

export type MetricTone =
  | 'neutral'
  | 'emerald'
  | 'blue'
  | 'gold'
  | 'positive'
  | 'negative'
  | 'warning';

interface MetricCardProps {
  label: string;
  value: ReactNode;
  detail?: string;
  icon?: ReactNode;
  tone?: MetricTone;
  className?: string;
  testId?: string;
}

const VALUE_TONE_CLASSES: Record<MetricTone, string> = {
  neutral: 'text-[var(--text-primary)]',
  emerald: 'text-[var(--accent-emerald)]',
  blue: 'text-[var(--accent-blue)]',
  gold: 'text-[var(--accent-gold)]',
  positive: 'text-[var(--status-positive)]',
  negative: 'text-[var(--status-negative)]',
  warning: 'text-[var(--status-warning)]',
};

const ICON_TONE_CLASSES: Record<MetricTone, string> = {
  neutral: 'text-[var(--text-secondary)] bg-[var(--bg-secondary)] border-[var(--border-subtle)]',
  emerald: 'text-[var(--accent-emerald)] bg-[#19C995]/10 border-[#19C995]/25',
  blue: 'text-[var(--accent-blue)] bg-[#38A9F4]/10 border-[#38A9F4]/25',
  gold: 'text-[var(--accent-gold)] bg-[#D6AD55]/10 border-[#D6AD55]/25',
  positive: 'text-[var(--status-positive)] bg-[#24C78A]/10 border-[#24C78A]/25',
  negative: 'text-[var(--status-negative)] bg-[#F16B75]/10 border-[#F16B75]/25',
  warning: 'text-[var(--status-warning)] bg-[#EAB45B]/10 border-[#EAB45B]/25',
};

export function MetricCard({
  label,
  value,
  detail,
  icon,
  tone = 'neutral',
  className = '',
  testId,
}: MetricCardProps) {
  return (
    <div
      data-testid={testId}
      className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 flex flex-col justify-between gap-2 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--text-secondary)] truncate">{label}</span>
        {icon && (
          <span
            className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${ICON_TONE_CLASSES[tone]}`}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>
      <div className={`font-mono-num text-lg sm:text-xl font-bold tracking-tight ${VALUE_TONE_CLASSES[tone]}`}>
        {value}
      </div>
      {detail && <p className="text-xs text-[var(--text-secondary)] truncate">{detail}</p>}
    </div>
  );
}
