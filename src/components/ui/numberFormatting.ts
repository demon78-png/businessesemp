import { formatCurrency } from '../../game/formulas';

/**
 * Formats an exact full-precision currency string without K/M/B/T abbreviation
 * for inspection tooltips and exact numeric disclosures.
 */
export function formatExactCurrency(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '$0.00';
  }
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  return `${sign}$${abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatExactRate(perSec: number): string {
  return `${formatExactCurrency(perSec)}/s`;
}

export function isAbbreviatedValue(amount: number): boolean {
  if (!Number.isFinite(amount)) return false;
  return formatCurrency(amount) !== formatExactCurrency(amount);
}
