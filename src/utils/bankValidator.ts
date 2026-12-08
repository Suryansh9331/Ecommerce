/**
 * Mirror of the backend IFSC + account-number validator.
 *
 * Kept client-side so the merchant gets instant feedback as they type,
 * but the backend re-runs this on save — don't rely on it for security,
 * just UX.
 */

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const ACCOUNT_MIN_LEN = 9;
const ACCOUNT_MAX_LEN = 18;


export function normalizeIfsc(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidIfsc(raw: string | null | undefined): boolean {
  const s = normalizeIfsc(raw);
  if (!s) return false;
  return IFSC_REGEX.test(s);
}

export function normalizeAccountNumber(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/[\s-]+/g, '');
}

export function isValidAccountNumber(raw: string | null | undefined): boolean {
  const s = normalizeAccountNumber(raw);
  if (!s) return false;
  if (!/^\d+$/.test(s)) return false;
  return s.length >= ACCOUNT_MIN_LEN && s.length <= ACCOUNT_MAX_LEN;
}

export interface BankValidationResult {
  ok: boolean;
  errors: {
    account_number?: string;
    ifsc_code?: string;
  };
  normalized: {
    account_number: string;
    ifsc_code: string;
  };
}

export function validateBankDetails(
  accountNumber: string | null | undefined,
  ifsc: string | null | undefined
): BankValidationResult {
  const errors: BankValidationResult['errors'] = {};
  const acc = normalizeAccountNumber(accountNumber);
  const code = normalizeIfsc(ifsc);

  if (!isValidAccountNumber(acc)) {
    errors.account_number = 'Must be 9-18 digits — no letters or spaces.';
  }
  if (!isValidIfsc(code)) {
    errors.ifsc_code = "IFSC must be 11 chars: 4 letters + '0' + 6 alphanumeric (e.g. HDFC0001234).";
  }
  return {
    ok: Object.keys(errors).length === 0,
    errors,
    normalized: {
      account_number: acc,
      ifsc_code: code,
    },
  };
}
