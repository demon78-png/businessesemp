import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPlainInputAmount,
  parsePositiveAmountInput,
  validateLoanPrincipalInput,
} from './financeHelpers';

test('formatPlainInputAmount avoids scientific notation for large numbers', () => {
  assert.equal(formatPlainInputAmount(1e21), '1000000000000000000000');
  assert.equal(formatPlainInputAmount(1234.567), '1234.56');
  assert.equal(formatPlainInputAmount(-50), '0');
});

test('parsePositiveAmountInput accepts valid plain dollar strings and rejects scientific or negative values', () => {
  assert.deepEqual(parsePositiveAmountInput('250.50'), {
    valid: true,
    amount: 250.5,
    error: null,
  });
  assert.deepEqual(parsePositiveAmountInput('1,500'), {
    valid: true,
    amount: 1500,
    error: null,
  });
  assert.equal(parsePositiveAmountInput('1e6').valid, false);
  assert.equal(parsePositiveAmountInput('-100').valid, false);
  assert.equal(parsePositiveAmountInput('0').valid, false);
  assert.equal(parsePositiveAmountInput('   ').valid, false);
});

test('validateLoanPrincipalInput returns specific validation messages', () => {
  const belowMin = validateLoanPrincipalInput({
    rawInput: '50',
    minPrincipal: 250,
    maxPrincipal: 5000,
    remainingCredit: 3000,
    activeLoanCount: 0,
    maxActiveLoans: 3,
    hasOverdueLoan: false,
  });
  assert.equal(belowMin.canTake, false);
  assert.match(belowMin.reason ?? '', /minimum/i);

  const overCredit = validateLoanPrincipalInput({
    rawInput: '4000',
    minPrincipal: 250,
    maxPrincipal: 5000,
    remainingCredit: 3000,
    activeLoanCount: 0,
    maxActiveLoans: 3,
    hasOverdueLoan: false,
  });
  assert.equal(overCredit.canTake, false);
  assert.match(overCredit.reason ?? '', /credit/i);

  const validLoan = validateLoanPrincipalInput({
    rawInput: '1500',
    minPrincipal: 250,
    maxPrincipal: 5000,
    remainingCredit: 3000,
    activeLoanCount: 1,
    maxActiveLoans: 3,
    hasOverdueLoan: false,
  });
  assert.equal(validLoan.canTake, true);
  assert.equal(validLoan.principal, 1500);
  assert.equal(validLoan.reason, null);
});
