export interface AmountParseResult {
  valid: boolean;
  amount: number;
  error: string | null;
}

/**
 * Formats a non-negative number into a plain decimal string without scientific notation
 * (no `e+` / `e-`) for safe use in controlled text/number inputs.
 */
export function formatPlainInputAmount(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '0';
  }
  if (value >= 1e13) {
    const whole = Math.floor(value);
    return Number.isSafeInteger(whole) ? String(whole) : BigInt(whole).toString();
  }
  const factor = 10 ** maxDecimals;
  const floored = Math.floor(value * factor + 1e-9) / factor;
  if (floored <= 0) {
    return '0';
  }
  return floored.toLocaleString('en-US', {
    useGrouping: false,
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

/**
 * Parses and validates a positive monetary input string entered by the user.
 * Rejects scientific notation (`e`/`E`), commas/symbols-only junk, `<= 0`, and non-finite numbers.
 */
export function parsePositiveAmountInput(rawInput: string): AmountParseResult {
  const trimmed = rawInput.trim().replaceAll(',', '');
  if (!trimmed) {
    return { valid: false, amount: 0, error: 'Enter an amount greater than $0.' };
  }
  if (/[eE]/.test(trimmed)) {
    return { valid: false, amount: 0, error: 'Enter a plain dollar amount without scientific notation.' };
  }
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return { valid: false, amount: 0, error: 'Enter a valid positive amount (up to 2 decimal places).' };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { valid: false, amount: 0, error: 'Amount must be greater than $0.' };
  }
  return { valid: true, amount: parsed, error: null };
}

export interface LoanValidationParams {
  rawInput: string;
  minPrincipal: number;
  maxPrincipal: number;
  remainingCredit: number;
  activeLoanCount: number;
  maxActiveLoans: number;
  hasOverdueLoan: boolean;
}

export interface LoanValidationResult {
  valid: boolean;
  canTake: boolean;
  principal: number;
  reason: string | null;
}

export function validateLoanPrincipalInput(params: LoanValidationParams): LoanValidationResult {
  const parsed = parsePositiveAmountInput(params.rawInput);
  if (!parsed.valid) {
    return {
      valid: false,
      canTake: false,
      principal: 0,
      reason: parsed.error,
    };
  }
  const amount = parsed.amount;
  if (amount < params.minPrincipal) {
    return {
      valid: false,
      canTake: false,
      principal: amount,
      reason: `Below minimum principal ($${params.minPrincipal.toLocaleString('en-US')}).`,
    };
  }
  if (amount > params.maxPrincipal) {
    return {
      valid: false,
      canTake: false,
      principal: amount,
      reason: `Exceeds facility cap ($${params.maxPrincipal.toLocaleString('en-US')}).`,
    };
  }
  if (params.hasOverdueLoan) {
    return {
      valid: true,
      canTake: false,
      principal: amount,
      reason: 'Resolve overdue loans before borrowing.',
    };
  }
  if (params.activeLoanCount >= params.maxActiveLoans) {
    return {
      valid: true,
      canTake: false,
      principal: amount,
      reason: `Max ${params.maxActiveLoans} active loans reached.`,
    };
  }
  if (amount > params.remainingCredit + 1e-6) {
    return {
      valid: true,
      canTake: false,
      principal: amount,
      reason: 'Exceeds your available borrowing credit.',
    };
  }
  return {
    valid: true,
    canTake: true,
    principal: amount,
    reason: null,
  };
}
