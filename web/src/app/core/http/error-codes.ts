import { HttpErrorResponse } from '@angular/common/http';

import { ProblemDetails } from '../api/models';

/** Error codes the UI has a localized message for (keys under `errors.*`). */
export const KNOWN_ERROR_CODES = [
  'VALIDATION_FAILED',
  'UNAUTHORIZED',
  'SESSION_EXPIRED',
  'INVALID_CREDENTIALS',
  'FORBIDDEN',
  'NOT_FOUND',
  'CLINIC_NOT_FOUND',
  'JOB_NOT_FOUND',
  'FEATURE_NOT_FOUND',
  'FEATURE_NOT_AVAILABLE',
  'SLUG_TAKEN',
  'COUPON_CODE_TAKEN',
  'EMAIL_TAKEN',
  'PHONE_TAKEN',
  'PHONE_IN_USE',
  'PATIENT_ACCOUNT_CONFIRMATION_REQUIRED',
  'CLINIC_REQUEST_NOT_PENDING',
  'LAST_ADMIN',
  'JOB_IN_PROGRESS',
  'CLINIC_NOT_ACTIVE',
  'INTERNAL_ERROR',
  'NETWORK',
] as const;

export function problemOf(error: unknown): ProblemDetails | null {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error === 'object') {
    return error.error as ProblemDetails;
  }
  return null;
}

/** Stable machine code for an HTTP failure: the API's `code`, or one derived from the status. */
export function errorCode(error: unknown): string {
  const problem = problemOf(error);
  if (problem?.code) return problem.code;
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'NETWORK';
    if (error.status === 401) return 'UNAUTHORIZED';
    if (error.status === 403) return 'FORBIDDEN';
    if (error.status === 404) return 'NOT_FOUND';
    if (error.status >= 500) return 'INTERNAL_ERROR';
  }
  return 'UNKNOWN';
}

export function errorMessageKey(code: string): string {
  return (KNOWN_ERROR_CODES as readonly string[]).includes(code)
    ? `errors.${code}`
    : 'errors.UNKNOWN';
}

/**
 * API validation messages the console has its own wording for. The API answers in English even when the console asks
 * for Arabic (the language interceptor sends Accept-Language), so an Arabic supervisor was reading
 * "Enter a valid Egyptian phone number..." inside a fully Arabic screen. Matching the message text keeps the fix on the
 * console side; anything not listed here still falls through to the API's own words.
 */
const KNOWN_API_MESSAGES: readonly (readonly [RegExp, string])[] = [
  [/valid egyptian phone number/i, 'errors.INVALID_CLINIC_PHONE'],
  [/valid egyptian mobile number/i, 'errors.INVALID_MOBILE'],
  [/slug is already used/i, 'errors.SLUG_TAKEN'],
  // The platform coupon form and the settlement period, in the order the API can refuse them. The console has its own
  // Arabic for each, because the API answers in English whatever language the console asked for.
  [/code must be 3-20 characters/i, 'validation.couponCode'],
  [/this code is already in use/i, 'errors.COUPON_CODE_TAKEN'],
  [/validto must not be before validfrom/i, 'validation.couponDates'],
  [/^to must not be before from/i, 'validation.periodDates'],
  [/a percent discount is at most 100/i, 'validation.couponPercent'],
  [/pick at least one clinic/i, 'validation.couponClinics'],
  [/value must be greater than zero/i, 'validation.couponValue'],
];

/** The console's own message key for a known API validation text, or null when it has none. */
export function knownApiMessageKey(text: string | undefined): string | null {
  if (!text) return null;
  for (const [pattern, key] of KNOWN_API_MESSAGES) {
    if (pattern.test(text)) return key;
  }
  return null;
}

/** Field errors of a 400 problem, keyed by field name. */
export function fieldErrors(error: unknown): Record<string, string[]> {
  return problemOf(error)?.errors ?? {};
}

/**
 * The same field errors keyed by lower-case field name, which is how a form looks one up: the API names the field the
 * way its own contract does, and a form should not miss the reason because of the case it arrived in.
 */
export function fieldErrorsByField(error: unknown): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(fieldErrors(error)).map(([field, messages]) => [field.toLowerCase(), messages]),
  );
}

/**
 * The most specific thing the API said about a failure, in the order that helps the supervisor most: the field message
 * it returned for a 400, then a code the console has its own text for, then the API's own `detail` (the API already
 * answers in the console's language, see language.interceptor), and only then the generic line.
 *
 * Before this, an unknown code such as the API's PHONE_IN_USE fell straight through to "Something went wrong" and the
 * supervisor never saw why the request was refused.
 */
export function errorText(error: unknown): { key: string } | { text: string } {
  const problem = problemOf(error);
  const field = problem?.errors ? Object.values(problem.errors).flat()[0] : undefined;
  if (field) {
    const key = knownApiMessageKey(field);
    return key ? { key } : { text: field };
  }
  const code = errorCode(error);
  if ((KNOWN_ERROR_CODES as readonly string[]).includes(code)) return { key: errorMessageKey(code) };
  if (problem?.detail) {
    const key = knownApiMessageKey(problem.detail);
    return key ? { key } : { text: problem.detail };
  }
  return { key: 'errors.UNKNOWN' };
}
