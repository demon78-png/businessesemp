import type { ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

export type StatusTone = 'neutral' | 'positive' | 'negative' | 'warning' | 'info' | 'gold';

interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  icon?: ReactNode;
  className?: string;
  testId?: string;
}

const TONE_STYLES: Record<StatusTone, string> = {
  neutral: 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
  positive: 'bg-[#24C78A]/12 border-[#24C78A]/35 text-[#4CE0A8]',
  negative: 'bg-[#F16B75]/12 border-[#F16B75]/35 text-[#F68D95]',
  warning: 'bg-[#EAB45B]/12 border-[#EAB45B]/35 text-[#F2C77D]',
  info: 'bg-[#38A9F4]/12 border-[#38A9F4]/35 text-[#6EC2F7]',
  gold: 'bg-[#D6AD55]/14 border-[#D6AD55]/35 text-[#E5C478]',
};

function getDefaultIcon(tone: StatusTone): ReactNode {
  switch (tone) {
    case 'positive':
      return <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case 'negative':
      return <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case 'info':
    case 'gold':
      return <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    default:
      return null;
  }
}

export function StatusBadge({
  label,
  tone = 'neutral',
  icon,
  className = '',
  testId,
}: StatusBadgeProps) {
  return (
    <span
      data-testid={testId}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium whitespace-nowrap shrink-0 ${TONE_STYLES[tone]} ${className}`}
    >
      {icon !== undefined ? icon : getDefaultIcon(tone)}
      <span>{label}</span>
    </span>
  );
}
