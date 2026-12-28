import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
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
  governorateNameAr: 'القاهرة',
  governorateNameEn: 'Cairo',
  cityId: 'c1',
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
        { id: 'c1', governorateId: 'g1', nameAr: 'مدينة نصر', nameEn: 'Nasr City', sortOrder: 1, isActive: true },
      ],
    },
  ],
};

describe('ClinicRequestApproveDialog', () => {
  let closed: unknown;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let http: HttpTestingController;

  async function open(data: ClinicSignupRequest) {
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
    http.expectOne((r) => r.url.includes('/console/places')).flush(places);
    await fixture.whenStable();
    return fixture;
  }

  const model = (fixture: Awaited<ReturnType<typeof open>>) =>
    fixture.componentInstance as unknown as {
      draft: {
        nameAr: string;
        nameEn: string;
        addressAr: string;
        addressEn: string;
        phone: string;
        slug: string;
        governorateId: string;
        cityId: string;
      };
      callConfirmed: { set(value: boolean): void };
      complete(): boolean;
      save(): Promise<void>;
    };

  const confirmButton = (fixture: Awaited<ReturnType<typeof open>>) => {
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    return buttons[buttons.length - 1] as HTMLButtonElement;
  };

  // Owner decision of 28 Dec: a number that is already a patient account is approved only after the admin calls it.
  it('keeps the approval shut until the call is confirmed for a patient account', async () => {
    const fixture = await open(request({ phoneHasPatientAccount: true }));
    const el = fixture.nativeElement as HTMLElement;
    const dialog = model(fixture);

    expect(el.textContent).toContain('This number already has a patient account');
    expect(el.querySelector('mat-checkbox')).not.toBeNull();

    // The address is the admin's to add, and the call is not confirmed yet: nothing to send.
    dialog.draft.addressAr = 'شارع';
    dialog.draft.addressEn = 'Street';
    fixture.detectChanges();
    expect(dialog.complete()).toBe(false);
    expect(confirmButton(fixture).disabled).toBe(true);

    dialog.callConfirmed.set(true);
    fixture.detectChanges();
    expect(dialog.complete()).toBe(true);
    expect(confirmButton(fixture).disabled).toBe(false);
  });

  it('sends the clinic fields and the confirmation the API requires', async () => {
    const fixture = await open(request({ phoneHasPatientAccount: true }));
    const dialog = model(fixture);
    dialog.draft.addressAr = 'شارع';
    dialog.draft.addressEn = 'Street';
    dialog.callConfirmed.set(true);

    const saving = dialog.save();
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
    const el = fixture.nativeElement as HTMLElement;
    const dialog = model(fixture);

    expect(el.textContent).not.toContain('This number already has a patient account');
    expect(el.querySelector('mat-checkbox')).toBeNull();

    dialog.draft.addressAr = 'شارع';
    dialog.draft.addressEn = 'Street';
    fixture.detectChanges();
    expect(dialog.complete()).toBe(true);

    const saving = dialog.save();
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

  it('will not approve without the address the admin adds', async () => {
    const fixture = await open(request());
    const dialog = model(fixture);

    expect(dialog.complete()).toBe(false);
    dialog.draft.addressAr = 'شارع';
    expect(dialog.complete()).toBe(false);
    dialog.draft.addressEn = 'Street';
    expect(dialog.complete()).toBe(true);
  });

  it('keeps the dialog open and says why when the API refuses the approval', async () => {
    const fixture = await open(request({ phoneHasPatientAccount: true }));
    const dialog = model(fixture);
    dialog.draft.addressAr = 'شارع';
    dialog.draft.addressEn = 'Street';
    dialog.callConfirmed.set(true);

    const saving = dialog.save();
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
