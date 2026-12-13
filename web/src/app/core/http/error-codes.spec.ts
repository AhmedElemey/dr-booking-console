import { HttpErrorResponse } from '@angular/common/http';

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
        errors: { phone: ['Enter a valid Egyptian mobile number, for example 01012345678.'] },
      }),
    );
    expect(text).toEqual({ text: 'Enter a valid Egyptian mobile number, for example 01012345678.' });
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
