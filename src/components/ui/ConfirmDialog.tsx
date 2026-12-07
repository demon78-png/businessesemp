import { useEffect, type ReactNode } from 'react';
import { motion } from 'motion/react';

interface ConfirmDialogProps {
  title: string;
  titleId: string;
  subtitle?: string;
  icon?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  onClose?: () => void;
  closeOnBackdrop?: boolean;
  maxWidthClass?: string;
  accentBorderClass?: string;
  testId?: string;
}

export function ConfirmDialog({
  title,
  titleId,
  subtitle,
  icon,
  children,
  footer,
  onClose,
  closeOnBackdrop = true,
  maxWidthClass = 'max-w-md',
  accentBorderClass = 'border-[var(--border-subtle)]',
  testId,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid={testId}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={(e) => {
        if (closeOnBackdrop && onClose && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className={`w-full ${maxWidthClass} max-h-[90dvh] overflow-y-auto rounded-2xl border ${accentBorderClass} bg-[var(--surface-elevated)] p-6 space-y-5 shadow-2xl`}
      >
        <div className="flex items-start gap-3.5">
          {icon && <div className="shrink-0">{icon}</div>}
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="space-y-4">{children}</div>

        {footer && <div className="flex flex-wrap items-center justify-end gap-3 pt-1">{footer}</div>}
      </motion.div>
    </div>
  );
}
