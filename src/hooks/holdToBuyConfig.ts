export interface HoldToBuyConfig {
  /** Delay before continuous auto-repeat starts after initial press (ms). */
  readonly initialDelayMs: number;
  /** Cadence between repeated purchases while held (ms). */
  readonly repeatIntervalMs: number;
  /** Duration of the subtle purchase confirmation pulse animation (ms). */
  readonly pulseDurationMs: number;
}

/**
 * Single source of truth for Hold-to-Buy timing across the app.
 */
export const HOLD_TO_BUY_CONFIG: HoldToBuyConfig = {
  initialDelayMs: 350,
  repeatIntervalMs: 120,
  pulseDurationMs: 220,
} as const;
