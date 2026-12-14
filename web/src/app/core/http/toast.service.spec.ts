import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';

import en from '../../../../public/i18n/en.json';
import { provideTestTranslations } from '../../../testing/test-providers';
import { ToastService } from './toast.service';

// QA C-03: adding a team member whose phone belongs to another account showed "Something went wrong." - the console
// looked the code up, did not know PHONE_IN_USE, and fell back to the generic line. The supervisor now reads the API's
// own reason.
describe('the error toast', () => {
  function toast() {
    const open = vi.fn();
    TestBed.configureTestingModule({
      providers: [provideTestTranslations('en'), { provide: MatSnackBar, useValue: { open } }],
    });
    return { service: TestBed.inject(ToastService), open };
  }

  const failure = (status: number, body: Record<string, unknown>) =>
    new HttpErrorResponse({ status, error: body, url: 'http://api.test/api/v1/x' });

  it('shows why a duplicate phone number was refused, not "Something went wrong"', () => {
    const { service, open } = toast();
    service.error(failure(409, { code: 'PHONE_IN_USE', detail: 'This phone number belongs to another account type.' }));

    expect(open).toHaveBeenCalledTimes(1);
    const message = open.mock.calls[0][0] as string;
    expect(message).toBe(en.errors.PHONE_IN_USE);
    expect(message).not.toBe(en.errors.UNKNOWN);
  });

  it('shows the field message of a 400 rather than a generic line', () => {
    const { service, open } = toast();
    service.error(
      failure(400, { code: 'VALIDATION_FAILED', errors: { city: ['Cairo is not one of the platform cities.'] } }),
    );

    expect(open.mock.calls[0][0]).toBe('Cairo is not one of the platform cities.');
  });

  it("keeps the API's detail when it has no text for the code", () => {
    const { service, open } = toast();
    service.error(failure(409, { code: 'SOMETHING_NEW', detail: 'The clinic is locked while a job runs.' }));

    expect(open.mock.calls[0][0]).toBe('The clinic is locked while a job runs.');
  });
});
