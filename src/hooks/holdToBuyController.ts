import { HOLD_TO_BUY_CONFIG, type HoldToBuyConfig } from './holdToBuyConfig';

export type HoldPhase = 'idle' | 'priming' | 'repeating';

export interface HoldTimerDriver {
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
  setInterval: (fn: () => void, ms: number) => ReturnType<typeof setInterval>;
  clearInterval: (id: ReturnType<typeof setInterval>) => void;
}

export interface HoldToBuyStateSnapshot {
  phase: HoldPhase;
  purchaseCount: number;
  active: boolean;
}

export interface HoldToBuyControllerOptions {
  /**
   * Executes one purchase attempt using live state.
   * Returning `false` signals the item is unaffordable, maxed, or locked and stops holding immediately.
   */
  onAttemptPurchase: () => boolean;
  canStart?: () => boolean;
  onStateChange?: (snapshot: HoldToBuyStateSnapshot) => void;
  config?: HoldToBuyConfig;
  timers?: HoldTimerDriver;
}

const DEFAULT_TIMERS: HoldTimerDriver = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id),
  setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
  clearInterval: (id) => globalThis.clearInterval(id),
};

/**
 * Deterministic controller managing Hold-to-Buy priming, repeat intervals,
 * duplicate-loop prevention, and timer cleanup.
 */
export class HoldToBuyController {
  private readonly onAttemptPurchase: () => boolean;
  private readonly canStart: () => boolean;
  private readonly onStateChange?: (snapshot: HoldToBuyStateSnapshot) => void;
  private readonly config: HoldToBuyConfig;
  private readonly timers: HoldTimerDriver;

  private phase: HoldPhase = 'idle';
  private purchaseCount = 0;
  private activeToken = 0;
  private delayTimer: ReturnType<typeof setTimeout> | null = null;
  private repeatTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: HoldToBuyControllerOptions) {
    this.onAttemptPurchase = options.onAttemptPurchase;
    this.canStart = options.canStart ?? (() => true);
    this.onStateChange = options.onStateChange;
    this.config = options.config ?? HOLD_TO_BUY_CONFIG;
    this.timers = options.timers ?? DEFAULT_TIMERS;
  }

  getSnapshot(): HoldToBuyStateSnapshot {
    return {
      phase: this.phase,
      purchaseCount: this.purchaseCount,
      active: this.phase !== 'idle',
    };
  }

  private emit(): void {
    this.onStateChange?.(this.getSnapshot());
  }

  private clearAllTimers(): void {
    if (this.delayTimer !== null) {
      this.timers.clearTimeout(this.delayTimer);
      this.delayTimer = null;
    }
    if (this.repeatTimer !== null) {
      this.timers.clearInterval(this.repeatTimer);
      this.repeatTimer = null;
    }
  }

  /**
   * Begins a hold interaction: buys once immediately, then primes the 350ms delay
   * before repeating at 120ms intervals until stopped or purchase returns false.
   */
  start(): boolean {
    // Prevent duplicate loops if already holding or priming
    if (this.phase !== 'idle') {
      return false;
    }
    if (!this.canStart()) {
      return false;
    }

    this.clearAllTimers();
    const token = ++this.activeToken;

    const firstSucceeded = this.onAttemptPurchase();
    if (!firstSucceeded) {
      this.phase = 'idle';
      this.purchaseCount = 0;
      this.emit();
      return false;
    }

    // In case onAttemptPurchase triggered a synchronous stop()
    if (token !== this.activeToken) {
      return true;
    }

    this.phase = 'priming';
    this.purchaseCount = 1;
    this.emit();

    this.delayTimer = this.timers.setTimeout(() => {
      if (token !== this.activeToken || this.phase !== 'priming') {
        return;
      }
      this.delayTimer = null;

      // Second purchase fires right as continuous repeat kicks in
      if (!this.runRepeatStep(token)) {
        return;
      }

      this.phase = 'repeating';
      this.emit();

      this.repeatTimer = this.timers.setInterval(() => {
        this.runRepeatStep(token);
      }, this.config.repeatIntervalMs);
    }, this.config.initialDelayMs);

    return true;
  }

  private runRepeatStep(token: number): boolean {
    if (token !== this.activeToken || this.phase === 'idle') {
      return false;
    }
    if (!this.canStart()) {
      this.stop();
      return false;
    }

    const ok = this.onAttemptPurchase();
    if (token !== this.activeToken) {
      return false;
    }
    if (!ok) {
      this.stop();
      return false;
    }

    this.purchaseCount += 1;
    this.emit();
    return true;
  }

  /**
   * Immediately halts any pending delay or repeat timers and resets hold state.
   */
  stop(): void {
    this.activeToken += 1;
    this.clearAllTimers();
    if (this.phase !== 'idle' || this.purchaseCount !== 0) {
      this.phase = 'idle';
      this.purchaseCount = 0;
      this.emit();
    }
  }

  /**
   * Alias for stop() used during component unmount or navigation away.
   */
  dispose(): void {
    this.stop();
  }
}
