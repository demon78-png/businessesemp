import { useState } from 'react';
import { formatCurrency, formatRate } from '../../game/formulas';
import { formatExactCurrency, formatExactRate } from './numberFormatting';

interface NumberDisplayProps {
  value: number;
  kind?: 'currency' | 'rate' | 'integer';
  inspectable?: boolean;
  className?: string;
}

/**
 * Displays compact currency/rate notation with tabular figures while exposing
 * the exact un-abbreviated figure via native title and optional tap inspection.
 */
export function NumberDisplay({
  value,
  kind = 'currency',
  inspectable = false,
  className = '',
}: NumberDisplayProps) {
  const [showExact, setShowExact] = useState(false);

  const compact =
    kind === 'rate'
      ? formatRate(value)
      : kind === 'integer'
        ? Math.round(Number.isFinite(value) ? value : 0).toLocaleString('en-US')
        : formatCurrency(value);

  const exact =
    kind === 'rate'
      ? formatExactRate(value)
      : kind === 'integer'
        ? Math.round(Number.isFinite(value) ? value : 0).toLocaleString('en-US')
        : formatExactCurrency(value);

  const hasDifference = compact !== exact;

  if (!inspectable || !hasDifference) {
    return (
      <span title={hasDifference ? exact : undefined} className={`font-mono-num ${className}`}>
        {compact}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setShowExact((prev) => !prev)}
      title={showExact ? `Compact: ${compact}` : `Exact: ${exact} (click to toggle)`}
      aria-label={showExact ? `${exact}, show compact` : `${compact}, exact value ${exact}`}
      className={`font-mono-num inline text-left cursor-pointer underline decoration-dotted decoration-[var(--border-subtle)] underline-offset-4 hover:decoration-[var(--accent-blue)] transition-colors ${className}`}
    >
      {showExact ? exact : compact}
    </button>
  );
}
