import type { ReactNode } from 'react';

interface SectionCardProps {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  elevated?: boolean;
  className?: string;
  contentClassName?: string;
  testId?: string;
}

export function SectionCard({
  title,
  description,
  action,
  children,
  elevated = false,
  className = '',
  contentClassName = '',
  testId,
}: SectionCardProps) {
  return (
    <section
      data-testid={testId}
      className={`rounded-xl border border-[var(--border-subtle)] ${
        elevated ? 'bg-[var(--surface-elevated)]' : 'bg-[var(--surface-card)]'
      } p-5 sm:p-6 ${className}`}
    >
      {(title || action) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            {title && (
              <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--text-primary)] tracking-tight">
                {title}
              </h2>
            )}
            {description && (
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                {description}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={contentClassName}>{children}</div>
    </section>
  );
}
