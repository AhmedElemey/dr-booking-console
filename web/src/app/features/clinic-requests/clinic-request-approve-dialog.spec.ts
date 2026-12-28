import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { provideTestTranslations } from '../../../testing/test-providers';
import { ClinicSignupRequest } from '../../core/api/models';
import { ToastService } from '../../core/http/toast.service';
import { ClinicRequestApproveDialog } from './clinic-request-approve-dialog';

const request = (overrides: Partial<ClinicSignupRequest> = {}): ClinicSignupRequest => ({
  id: 'req-1',
  doctorNameAr: 'د. سارة',
  doctorNameEn: 'Dr Sara',
  phone: '+201012345678',
  syndicateNumber: '123456',
  specialtyId: 'sp-1',
  specialtyNameAr: 'أسنان',
  specialtyNameEn: 'Dentistry',
  clinicNameAr: 'عيادة سارة',
  clinicNameEn: 'Sara Clinic',
  governorateId: 'g1',
  cityId: 'c1',
  governorateNameAr: 'القاهرة',
  governorateNameEn: 'Cairo',
  cityNameAr: 'مدينة نصر',
  cityNameEn: 'Nasr City',
  note: null,
  status: 'pending',
  rejectReason: null,
  createdAt: '2026-12-28T10:00:00Z',
  decidedAt: null,
  decidedByAdminId: null,
  createdClinicId: null,
  phoneHasPatientAccount: false,
  accountRole: null,
  ...overrides,
});

const places = {
  governorates: [
    {
      id: 'g1',
      code: 'cairo',
      nameAr: 'القاهرة',
      nameEn: 'Cairo',
      sortOrder: 1,
      isActive: true,
      cities: [
        {
          id: 'c1',
          governorateId: 'g1',
          nameAr: 'مدينة نصر',
          nameEn: 'Nasr City',
          sortOrder: 1,
          isActive: true,
        },
      ],
    },
  ],
};

describe('ClinicRequestApproveDialog', () => {
  let closed: unknown;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let http: HttpTestingController;

  async function open(
    data: ClinicSignupRequest,
    failPlaces = false,
  ): Promise<ComponentFixture<ClinicRequestApproveDialog>> {
    closed = undefined;
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ClinicRequestApproveDialog],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        ...provideTestTranslations('en'),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: (value: unknown) => (closed = value) } },
        { provide: ToastService, useValue: toast },
      ],
    });
    const fixture = TestBed.createComponent(ClinicRequestApproveDialog);
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
    // The place selects are filled from the platform's own list before the form can be sent.
    const placesRequest = http.expectOne((r) => r.url.includes('/console/places'));
    if (failPlaces) {
      placesRequest.flush({ message: 'Server error' }, { status: 500, statusText: 'Server Error' });
    } else {
      placesRequest.flush(places);
    }
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  const model = (fixture: ComponentFixture<ClinicRequestApproveDialog>) =>
    fixture.componentInstance as unknown as {
      complete(): boolean;
      save(): Promise<void>;
    };

  const el = (fixture: ComponentFixture<ClinicRequestApproveDialog>) =>
    fixture.nativeElement as HTMLElement;

  /** Typed the way a supervisor types it, so the control and the model agree. */
  async function type(
    fixture: ComponentFixture<ClinicRequestApproveDialog>,
    name: string,
    value: string,
  ): Promise<void> {
    const input = el(fixture).querySelector(`input[name="${name}"]`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function tickCall(fixture: ComponentFixture<ClinicRequestApproveDialog>): void {
    const box = el(fixture).querySelector('mat-checkbox input') as HTMLInputElement;
    box.click();
    fixture.detectChanges();
  }

  const confirmButton = (fixture: ComponentFixture<ClinicRequestApproveDialog>) => {
    const buttons = [...el(fixture).querySelectorAll('button')];
    return buttons[buttons.length - 1] as HTMLButtonElement;
  };

  // Owner decision of 28 Dec: a number that is already a patient account is approved only after the admin calls it.
  it('keeps the approval shut until the call is confirmed for a patient account', async () => {
    const fixture = await open(request({ phoneHasPatientAccount: true }));

    expect(el(fixture).textContent).toContain('This number already has a patient account');
    expect(el(fixture).querySelector('mat-checkbox')).not.toBeNull();

    // The address is the admin's to add, and the call is not confirmed yet: nothing to send.
    await type(fixture, 'addressAr', 'شارع');
    await type(fixture, 'addressEn', 'Street');
    expect(model(fixture).complete()).toBe(false);
    expect(confirmButton(fixture).disabled).toBe(true);

    tickCall(fixture);
    expect(model(fixture).complete()).toBe(true);
    expect(confirmButton(fixture).disabled).toBe(false);
  });

  it('sends the clinic fields and the confirmation the API requires', async () => {
    const fixture = await open(request({ phoneHasPatientAccount: true }));
    await type(fixture, 'addressAr', 'شارع');
    await type(fixture, 'addressEn', 'Street');
    tickCall(fixture);

    const saving = model(fixture).save();
    await Promise.resolve();
    const post = http.expectOne(
      (r) => r.url.endsWith('/console/clinic-requests/req-1/approve') && r.method === 'POST',
    );
    expect(post.request.body).toEqual({
      clinic: {
        nameAr: 'عيادة سارة',
        nameEn: 'Sara Clinic',
        addressAr: 'شارع',
        addressEn: 'Street',
        governorateId: 'g1',
        cityId: 'c1',
        city: 'Nasr City',
        region: 'Cairo',
        phone: '+201012345678',
        timezone: 'Africa/Cairo',
        slug: null,
        latitude: null,
        longitude: null,
      },
      doctorNameAr: 'د. سارة',
      doctorNameEn: 'Dr Sara',
      patientAccountCallConfirmed: true,
    });

    const answer = {
      request: request({ status: 'approved' }),
      clinic: { id: 'clinic-9' },
      owner: { userId: 'u1', doctorId: 'd1' },
      ownerWasExistingPatient: true,
    };
    post.flush(answer);
    await saving;

    expect(closed).toEqual(answer);
  });

  // An ordinary number is approved without a call: the checkbox is not there to be ticked, and the flag stays false.
  it('asks for no call when the number is new to the platform', async () => {
    const fixture = await open(request());

    expect(el(fixture).textContent).not.toContain('This number already has a patient account');
    expect(el(fixture).querySelector('mat-checkbox')).toBeNull();

    await type(fixture, 'addressAr', 'شارع');
    await type(fixture, 'addressEn', 'Street');
    expect(model(fixture).complete()).toBe(true);

    const saving = model(fixture).save();
    await Promise.resolve();
    const post = http.expectOne((r) => r.url.endsWith('/approve'));
    expect(
      (post.request.body as { patientAccountCallConfirmed: boolean }).patientAccountCallConfirmed,
    ).toBe(false);
    post.flush({
      request: request({ status: 'approved' }),
      clinic: { id: 'clinic-9' },
      owner: {},
      ownerWasExistingPatient: false,
    });
    await saving;
  });

  // The form the doctor filled in can carry one typed name for both languages, and the English one builds his link:
  // the admin corrects it here, and an Arabic name is refused in that field.
  it('refuses an English name that is not in Latin script', async () => {
    const fixture = await open(request());

    await type(fixture, 'addressAr', 'شارع');
    await type(fixture, 'addressEn', 'Street');
    expect(model(fixture).complete()).toBe(true);

    await type(fixture, 'doctorNameEn', 'د. سارة');
    expect(model(fixture).complete()).toBe(false);
    expect(el(fixture).textContent).toContain('Latin letters only');

    await type(fixture, 'doctorNameEn', 'Dr Sara');
    await type(fixture, 'nameEn', 'عيادة');
    expect(model(fixture).complete()).toBe(false);

    await type(fixture, 'nameEn', 'Sara Clinic');
    expect(model(fixture).complete()).toBe(true);
  });

  it('clears Arabic names from English fields and keeps the Arabic names as references', async () => {
    const fixture = await open(request({ doctorNameEn: 'د. سارة', clinicNameEn: 'عيادة سارة' }));
    const doctorNameEn = el(fixture).querySelector('input[name="doctorNameEn"]') as HTMLInputElement;
    const clinicNameEn = el(fixture).querySelector('input[name="nameEn"]') as HTMLInputElement;

    expect(doctorNameEn.value).toBe('');
    expect(clinicNameEn.value).toBe('');
    expect(el(fixture).textContent).toContain('Type the name in English. Arabic: د. سارة');
    expect(el(fixture).textContent).toContain('Type the name in English. Arabic: عيادة سارة');
  });

  it('keeps Latin names prefilled in the English fields', async () => {
    const fixture = await open(request({ doctorNameEn: 'Dr Sara', clinicNameEn: 'Sara Clinic' }));

    expect((el(fixture).querySelector('input[name="doctorNameEn"]') as HTMLInputElement).value).toBe('Dr Sara');
    expect((el(fixture).querySelector('input[name="nameEn"]') as HTMLInputElement).value).toBe('Sara Clinic');
    expect(el(fixture).textContent).not.toContain('Type the name in English. Arabic:');
  });

  it('shows a city-list error inside the dialog and retries the load', async () => {
    const fixture = await open(request(), true);
    const text = () => el(fixture).textContent ?? '';
    const retryButton = (): HTMLButtonElement | undefined =>
      [...el(fixture).querySelectorAll('button')].find((button) => (button.textContent ?? '').includes('Retry'));

    expect(text()).toContain("Couldn't load the city list. Retry here.");
    expect(retryButton()).toBeDefined();
    await type(fixture, 'addressAr', 'شارع');
    await type(fixture, 'addressEn', 'Street');
    expect(model(fixture).complete()).toBe(false);

    retryButton()!.click();
    fixture.detectChanges();
    const retry = http.expectOne((r) => r.url.includes('/console/places'));
    retry.flush(places);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(text()).not.toContain("Couldn't load the city list. Retry here.");
    expect(model(fixture).complete()).toBe(true);
  });

  // The syndicate number is stored as digits only: an Arabic-Indic number is read as digits, and one that is not 3 to
  // 20 of them keeps the approval shut rather than creating a clinic with a number nobody can check.
  it('reads an Arabic-Indic syndicate number as digits', async () => {
    const fixture = await open(request({ syndicateNumber: '١٢٣٤٥' }));
    await type(fixture, 'addressAr', 'شارع');
    await type(fixture, 'addressEn', 'Street');

    expect(el(fixture).textContent).toContain('12345');
    expect(model(fixture).complete()).toBe(true);
  });

  it('refuses a syndicate number that is shorter than three digits', async () => {
    const fixture = await open(request({ syndicateNumber: '١٢' }));
    await type(fixture, 'addressAr', 'شارع');
    await type(fixture, 'addressEn', 'Street');

    expect(model(fixture).complete()).toBe(false);
    expect(el(fixture).textContent).toContain('3 to 20 digits');
  });

  it('will not approve without the address the admin adds', async () => {
    const fixture = await open(request());

    expect(model(fixture).complete()).toBe(false);
    await type(fixture, 'addressAr', 'شارع');
    expect(model(fixture).complete()).toBe(false);
    await type(fixture, 'addressEn', 'Street');
    expect(model(fixture).complete()).toBe(true);
  });

  it('keeps the dialog open and says why when the API refuses the approval', async () => {
    const fixture = await open(request({ phoneHasPatientAccount: true }));
    await type(fixture, 'addressAr', 'شارع');
    await type(fixture, 'addressEn', 'Street');
    tickCall(fixture);

    const saving = model(fixture).save();
    await Promise.resolve();
    const post = http.expectOne((r) => r.url.endsWith('/approve'));
    post.flush(
      { code: 'PHONE_IN_USE', detail: 'This phone number belongs to another account type.' },
      { status: 409, statusText: 'Conflict' },
    );
    await saving;

    expect(closed).toBeUndefined();
    expect(toast.error).toHaveBeenCalled();
  });
});
