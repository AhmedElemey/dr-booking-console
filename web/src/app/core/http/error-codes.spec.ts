import { HttpErrorResponse } from '@angular/common/http';

import ar from '../../../../public/i18n/ar.json';
import en from '../../../../public/i18n/en.json';
import { errorText } from './error-codes';

/** The 4xx the API answers with, shaped the way the interceptor sees it. */
function failure(status: number, body: Record<string, unknown>): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body, url: 'http://api.test/api/v1/x' });
}

// QA C-03: the console showed "Something went wrong." for every refusal, so a supervisor could not tell a duplicate
// phone number from a malformed one. The API's own words now reach the toast.
describe('what a failed call tells the supervisor', () => {
  it('names the field the API refused, instead of a generic line', () => {
    const text = errorText(
      failure(400, {
        code: 'VALIDATION_FAILED',
        errors: { city: ['Cairo is not one of the platform cities.'] },
      }),
    );
    expect(text).toEqual({ text: 'Cairo is not one of the platform cities.' });
  });

  // QA N-05: the API answers in English even when the console asks for Arabic, so these three refusals reached an
  // Arabic screen in English. They now resolve to the console's own Arabic sentence.
  it.each([
    [
      'the clinic phone',
      'Enter a valid Egyptian phone number, for example 0221234567 or 01012345678.',
      'INVALID_CLINIC_PHONE',
    ],
    [
      'the member mobile',
      'Enter a valid Egyptian mobile number, for example 01012345678.',
      'INVALID_MOBILE',
    ],
    ['the duplicate slug', 'Slug is already used by another clinic.', 'SLUG_TAKEN'],
  ])('speaks Arabic for %s instead of showing the API text', (_what, apiText, key) => {
    const text = errorText(failure(400, { code: 'VALIDATION_FAILED', errors: { field: [apiText] } }));
    expect(text).toEqual({ key: `errors.${key}` });
    expect((ar.errors as Record<string, string>)[key]).toBeTruthy();
    expect((ar.errors as Record<string, string>)[key]).not.toBe(
      (en.errors as Record<string, string>)[key],
    );
  });

  it('has its own text for the API code a duplicate phone number answers with', () => {
    expect(
      errorText(failure(409, { code: 'PHONE_IN_USE', detail: 'This phone number belongs to another account type.' })),
    ).toEqual({ key: 'errors.PHONE_IN_USE' });
    // The key resolves to a sentence, not to the key itself.
    expect((en.errors as Record<string, string>)['PHONE_IN_USE']).toBe('This phone number belongs to another account type.');
  });

  it("passes on the API's own detail for a code the console has no text for", () => {
    expect(errorText(failure(409, { code: 'SOMETHING_NEW', detail: 'The clinic is locked while a job runs.' }))).toEqual({
      text: 'The clinic is locked while a job runs.',
    });
  });

  it('falls back to the generic line only when the API said nothing useful', () => {
    expect(errorText(failure(500, {}))).toEqual({ key: 'errors.INTERNAL_ERROR' });
    expect(errorText(failure(418, { code: 'TEAPOT' }))).toEqual({ key: 'errors.UNKNOWN' });
    expect(errorText(new Error('boom'))).toEqual({ key: 'errors.UNKNOWN' });
  });
});
