import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  MouseEvent,
  PointerEvent,
} from 'react';
import { HOLD_TO_BUY_CONFIG } from './holdToBuyConfig';
import {
  HoldToBuyController,
  type HoldPhase,
  type HoldToBuyStateSnapshot,
} from './holdToBuyController';

export interface UseHoldToBuyOptions {
  /**
   * Called on initial press and every repeat tick while held.
   * Return `false` (or `void`, treated as `true` unless `disabled` becomes true)
   * when a purchase cannot complete to immediately stop holding.
   */
  onPurchase: () => boolean | void;
  disabled?: boolean;
  /** Disable hold-repeat for one-time purchases while preserving identical button behavior. */
  holdEnabled?: boolean;
}

export interface UseHoldToBuyResult {
  phase: HoldPhase;
  isHolding: boolean;
  isRepeating: boolean;
  purchaseCount: number;
  pulseKey: number;
  stopHold: () => void;
  buttonProps: {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void;
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => void;
    onPointerCancel: (e: PointerEvent<HTMLButtonElement>) => void;
    onLostPointerCapture: (e: PointerEvent<HTMLButtonElement>) => void;
    onClick: (e: MouseEvent<HTMLButtonElement>) => void;
    onContextMenu: (e: MouseEvent<HTMLButtonElement>) => void;
  };
}

export function useHoldToBuy({
  onPurchase,
  disabled = false,
  holdEnabled = true,
}: UseHoldToBuyOptions): UseHoldToBuyResult {
  const onPurchaseRef = useRef(onPurchase);
  onPurchaseRef.current = onPurchase;

  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const holdEnabledRef = useRef(holdEnabled);
  holdEnabledRef.current = holdEnabled;

  const activePointerIdRef = useRef<number | null>(null);
  const captureElementRef = useRef<HTMLButtonElement | null>(null);
  const suppressNextClickRef = useRef(false);
  const clickResetTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const [snapshot, setSnapshot] = useState<HoldToBuyStateSnapshot>({
    phase: 'idle',
    purchaseCount: 0,
    active: false,
  });
  const [pulseKey, setPulseKey] = useState(0);

  const triggerPulse = useCallback(() => {
    setPulseKey((prev) => prev + 1);
    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current);
    }
    pulseTimerRef.current = window.setTimeout(() => {
      pulseTimerRef.current = null;
    }, HOLD_TO_BUY_CONFIG.pulseDurationMs);
  }, []);

  const controllerRef = useRef<HoldToBuyController | null>(null);
  if (controllerRef.current === null) {
    controllerRef.current = new HoldToBuyController({
      canStart: () => !disabledRef.current,
      onAttemptPurchase: () => {
        if (disabledRef.current) return false;
        const result = onPurchaseRef.current();
        const succeeded = result !== false;
        if (succeeded) {
          triggerPulse();
        }
        return succeeded;
      },
      onStateChange: (next) => {
        setSnapshot(next);
      },
    });
  }

  const releaseCaptureIfNeeded = useCallback(() => {
    const el = captureElementRef.current;
    const pointerId = activePointerIdRef.current;
    if (el && pointerId !== null) {
      try {
        if (el.hasPointerCapture?.(pointerId)) {
          el.releasePointerCapture(pointerId);
        }
      } catch {
        // Synthetic events in tests may not support pointer capture
      }
    }
    activePointerIdRef.current = null;
    captureElementRef.current = null;
  }, []);

  const scheduleClickSuppressionReset = useCallback(() => {
    if (clickResetTimerRef.current !== null) {
      window.clearTimeout(clickResetTimerRef.current);
    }
    clickResetTimerRef.current = window.setTimeout(() => {
      suppressNextClickRef.current = false;
      clickResetTimerRef.current = null;
    }, 80);
  }, []);

  const stopHold = useCallback(() => {
    controllerRef.current?.stop();
    releaseCaptureIfNeeded();
  }, [releaseCaptureIfNeeded]);

  // Immediately stop if the button becomes disabled (unaffordable, max level, locked)
  useEffect(() => {
    if (disabled) {
      stopHold();
    }
  }, [disabled, stopHold]);

  // Global window/visibility safeguards while a hold is active (handles release outside button or tab switch)
  useEffect(() => {
    if (!snapshot.active) return;

    const handleGlobalEnd = () => {
      stopHold();
      scheduleClickSuppressionReset();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleGlobalEnd();
      }
    };

    window.addEventListener('pointerup', handleGlobalEnd, true);
    window.addEventListener('pointercancel', handleGlobalEnd, true);
    window.addEventListener('mouseup', handleGlobalEnd, true);
    window.addEventListener('blur', handleGlobalEnd);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('pointerup', handleGlobalEnd, true);
      window.removeEventListener('pointercancel', handleGlobalEnd, true);
      window.removeEventListener('mouseup', handleGlobalEnd, true);
      window.removeEventListener('blur', handleGlobalEnd);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [scheduleClickSuppressionReset, snapshot.active, stopHold]);

  // Full cleanup on unmount (e.g. closing BusinessDetailModal or switching tabs)
  useEffect(() => {
    return () => {
      controllerRef.current?.dispose();
      releaseCaptureIfNeeded();
      if (clickResetTimerRef.current !== null) {
        window.clearTimeout(clickResetTimerRef.current);
      }
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
    };
  }, [releaseCaptureIfNeeded]);

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLButtonElement>) => {
      if (disabledRef.current) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      // For one-time items where hold-repeat is disabled, let normal click/pointer flow handle it,
      // or still use immediate press with single stop. Supporting pointerdown consistently gives crisp feedback:
      suppressNextClickRef.current = true;
      if (clickResetTimerRef.current !== null) {
        window.clearTimeout(clickResetTimerRef.current);
        clickResetTimerRef.current = null;
      }

      if (!holdEnabledRef.current) {
        const res = onPurchaseRef.current();
        if (res !== false) {
          triggerPulse();
        }
        scheduleClickSuppressionReset();
        return;
      }

      if (activePointerIdRef.current !== null) {
        return;
      }

      activePointerIdRef.current = e.pointerId;
      captureElementRef.current = e.currentTarget;
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }

      const started = controllerRef.current?.start() ?? false;
      if (!started) {
        releaseCaptureIfNeeded();
        scheduleClickSuppressionReset();
      }
    },
    [releaseCaptureIfNeeded, scheduleClickSuppressionReset, triggerPulse]
  );

  const onPointerUp = useCallback(() => {
    stopHold();
    scheduleClickSuppressionReset();
  }, [scheduleClickSuppressionReset, stopHold]);

  const onPointerCancel = useCallback(() => {
    stopHold();
    scheduleClickSuppressionReset();
  }, [scheduleClickSuppressionReset, stopHold]);

  const onLostPointerCapture = useCallback(() => {
    stopHold();
    scheduleClickSuppressionReset();
  }, [scheduleClickSuppressionReset, stopHold]);

  const onClick = useCallback(
    (_e: MouseEvent<HTMLButtonElement>) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        if (clickResetTimerRef.current !== null) {
          window.clearTimeout(clickResetTimerRef.current);
          clickResetTimerRef.current = null;
        }
        return;
      }
      if (disabledRef.current) return;
      const result = onPurchaseRef.current();
      if (result !== false) {
        triggerPulse();
      }
    },
    [triggerPulse]
  );

  const onContextMenu = useCallback((e: MouseEvent<HTMLButtonElement>) => {
    // Prevent mobile browser long-press context menu from interrupting Hold-to-Buy
    e.preventDefault();
  }, []);

  return {
    phase: snapshot.phase,
    isHolding: snapshot.active,
    isRepeating: snapshot.phase === 'repeating',
    purchaseCount: snapshot.purchaseCount,
    pulseKey,
    stopHold,
    buttonProps: {
      onPointerDown,
      onPointerUp,
      onPointerCancel,
      onLostPointerCapture,
      onClick,
      onContextMenu,
    },
  };
}
