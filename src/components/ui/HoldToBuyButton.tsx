import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { HOLD_TO_BUY_CONFIG } from '../../hooks/holdToBuyConfig';
import { useHoldToBuy } from '../../hooks/useHoldToBuy';

export interface HoldToBuyButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    | 'onClick'
    | 'onPointerDown'
    | 'onPointerUp'
    | 'onPointerCancel'
    | 'onLostPointerCapture'
    | 'onContextMenu'
    | 'type'
  > {
  /**
   * Purchase handler invoked immediately on tap/press and repeatedly while held.
   * Returning `false` halts further hold-repeat purchases immediately.
   */
  onPurchase: () => boolean | void;
  /** Allows disabling hold-repeat for one-time upgrades while keeping tactile click behavior. */
  holdEnabled?: boolean;
  /** Tone for the subtle hold progress & repeat indicator strip. */
  indicatorTone?: 'emerald' | 'blue' | 'gold';
  children: ReactNode;
}

const INDICATOR_CLASSES: Record<NonNullable<HoldToBuyButtonProps['indicatorTone']>, string> = {
  emerald: 'bg-[#042419]/65',
  blue: 'bg-[#04182C]/60',
  gold: 'bg-[#291D05]/60',
};

export function HoldToBuyButton({
  onPurchase,
  disabled = false,
  holdEnabled = true,
  indicatorTone = 'emerald',
  className = '',
  children,
  ...rest
}: HoldToBuyButtonProps) {
  const { phase, isHolding, isRepeating, pulseKey, buttonProps } = useHoldToBuy({
    onPurchase,
    disabled,
    holdEnabled,
  });

  const barToneClass = INDICATOR_CLASSES[indicatorTone];

  return (
    <button
      type="button"
      disabled={disabled}
      data-hold-phase={phase}
      aria-busy={isRepeating || undefined}
      {...buttonProps}
      {...rest}
      className={`relative overflow-hidden select-none touch-manipulation [webkit-touch-callout:none] transition-transform duration-100 ${
        isHolding && !disabled ? 'scale-[0.97]' : ''
      } ${
        isRepeating && !disabled ? 'ring-2 ring-white/35' : ''
      } ${className}`}
    >
      {/* Subtle purchase confirmation pulse */}
      {pulseKey > 0 && !disabled && (
        <span
          key={pulseKey}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-white/20 animate-hold-pulse"
        />
      )}

      {/* Button content */}
      <span className="relative z-10 inline-flex items-center justify-center [gap:inherit] w-full">
        {children}
      </span>

      {/* Hold priming / active repeat indicator bar */}
      {holdEnabled && isHolding && !disabled && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-black/20"
        >
          {phase === 'priming' ? (
            <span
              className={`block h-full origin-left ${barToneClass} animate-hold-prime`}
              style={{ animationDuration: `${HOLD_TO_BUY_CONFIG.initialDelayMs}ms` }}
            />
          ) : (
            <span className={`block h-full w-full ${barToneClass}`} />
          )}
        </span>
      )}
    </button>
  );
}
