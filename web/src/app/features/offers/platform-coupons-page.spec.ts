import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import en from '../../../../public/i18n/en.json';
import { PlatformCoupon } from '../../core/api/models';
import { LanguageService } from '../../core/i18n/language.service';
import { ToastService } from '../../core/http/toast.service';
import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { PlatformCouponsPage } from './platform-coupons-page';

const coupon = {
  id: 'c1',
  code: 'PLATFORM10',
  titleAr: 'خصم المنصة',
  titleEn: 'Platform offer',
  descriptionAr: null,
  descriptionEn: null,
  discountType: 'Percent',
  value: 10,
  maxDiscountEgp: null,
  validFrom: '2026-12-01',
  validTo: '2027-01-01',
  maxRedemptions: null,
  perPatientLimit: 1,
  isActive: true,
  appliesToAllClinics: false,
  funding: 'Platform',
  firstBookingOnly: false,
  clinics: [{ clinicId: 'clinic-1', nameAr: 'عيادة', nameEn: 'Smile Care' }],
  redemptionsCount: 3,
  createdAt: '2026-12-17T00:00:00Z',
};

describe('PlatformCouponsPage', () => {
  let fixture: ComponentFixture<PlatformCouponsPage>;
  let http: HttpTestingController;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => element().textContent ?? '';

  beforeEach(async () => {
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(PlatformCouponsPage);
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
    await Promise.resolve();
  });

  afterEach(() => http.verify());

  // A draft with every field the page checks filled in, so a test that is about the API's answer reaches the API.
  const filledDraft = () => ({
    code: 'RAMADAN10',
    titleAr: 'خصم رمضان',
    titleEn: 'Ramadan offer',
    descriptionAr: '',
    descriptionEn: '',
    discountType: 'Percent' as const,
    value: 10,
    maxDiscountEgp: null,
    validFrom: '2026-12-01',
    validTo: '2027-01-01',
    maxRedemptions: null,
    perPatientLimit: 1,
    isActive: true,
    appliesToAllClinics: true,
    clinicIds: [] as string[],
    funding: 'Clinic' as const,
    firstBookingOnly: false,
  });

  async function settle(): Promise<void> {
    const coupons = http.expectOne((r) => r.url.includes('/console/platform-coupons'));
    coupons.flush({ items: [coupon], page: 1, pageSize: 100, totalCount: 1 });
    const clinics = http.expectOne((r) => r.url.includes('/console/clinics'));
    clinics.flush({ items: [], page: 1, pageSize: 100, totalCount: 0 });
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('lists the platform coupons with their reach, funding and uses', async () => {
    await settle();

    expect(text()).toContain('PLATFORM10');
    expect(text()).toContain('Platform offer');
    // The count is a placeholder that has to be substituted, not printed as it stands.
    expect(text()).toContain('Selected clinics: 1');
    expect(text()).toContain('Uses: 3');
    expect(text()).toContain('10%');
    expect(text()).not.toContain('{{count}}');
    expect(text()).toContain('Paid by');
  });

  it('offers no delete: a platform coupon has uses and a bill, so it is switched off instead', async () => {
    await settle();

    const labels = Array.from(element().querySelectorAll('button')).map((b) => (b.textContent ?? '').trim());
    expect(labels.some((label) => label.toLowerCase().includes('delete'))).toBe(false);
    // The edit form is where it is switched off, and it is on the page.
    expect(labels.some((label) => label.toLowerCase().includes('new coupon'))).toBe(true);
  });
  // Item 13: a coupon the platform runs for a patient who has never booked. The flag travels with the coupon, and an
  // edit that does not touch the box sends what the coupon already had.
  it('sends the first-booking flag, and only when the box is ticked', async () => {
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      startEdit(coupon: PlatformCoupon): void;
      draft: { set: (value: unknown) => void };
      save(): Promise<void>;
    };

    const saved = async (): Promise<boolean> => {
      const saving = page.save();
      await Promise.resolve();
      // A new coupon is a POST and an edit is a PUT to the coupon's own row.
      const request = http.expectOne(
        (r) =>
          r.url.includes('/console/platform-coupons') && (r.method === 'POST' || r.method === 'PUT'),
      );
      const body = request.request.body as { firstBookingOnly: boolean };
      // A failure keeps the form open, which is all this test needs: the body was already sent.
      request.flush({ status: 500, code: 'INTERNAL_ERROR' }, { status: 500, statusText: 'Server Error' });
      await saving;
      return body.firstBookingOnly;
    };

    page.startNew();
    // Filled, because an empty form is refused on the page and this test is about what the box sends.
    page.draft.set(filledDraft());
    fixture.detectChanges();
    expect(await saved()).toBe(false);

    const box = element().querySelector('input[name="firstBookingOnly"]') as HTMLInputElement;
    expect(box).toBeTruthy();
    box.click();
    fixture.detectChanges();
    expect(await saved()).toBe(true);

    // An edit opens with the coupon's own answer.
    page.startEdit({ ...coupon, firstBookingOnly: true } as unknown as PlatformCoupon);
    fixture.detectChanges();
    expect((element().querySelector('input[name="firstBookingOnly"]') as HTMLInputElement).checked).toBe(true);
    expect(await saved()).toBe(true);
  });

  // Item 11: a refused coupon used to answer with one generic toast, so the supervisor never learned which field the
  // API refused. Each reason now sits under its own field, and only a failure with no field to sit under is a toast.
  it('shows the API reason under the field it names', async () => {
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      draft: { set: (value: unknown) => void };
      save(): Promise<void>;
    };

    page.startNew();
    // A code the page itself accepts, so the API is the one that answers: the page's own check covers the shape of a
    // code, and a code that is already in use is only the API's to know.
    page.draft.set({ ...filledDraft(), code: 'TAKEN10' });
    fixture.detectChanges();
    const saving = page.save();
    await Promise.resolve();

    const request = http.expectOne((r) => r.url.endsWith('/console/platform-coupons') && r.method === 'POST');
    request.flush(
      {
        status: 400,
        code: 'VALIDATION_FAILED',
        errors: { code: ['this code is already in use.'] },
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await saving;
    fixture.detectChanges();

    // The search box is the first form field on the page, so the field the reason
    // belongs to is found from the input the API named, not by position.
    const field = element().querySelector('input[name="code"]')?.closest('mat-form-field');
    // The console's own sentence for this refusal, not the API's: it is the same in both languages now.
    expect(text()).toContain(en.errors.COUPON_CODE_TAKEN);
    expect(field?.querySelector('.field-error')?.textContent).toContain(en.errors.COUPON_CODE_TAKEN);
    // The reason is under the field, so the generic toast does not repeat it.
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('shows the reason in the console language, under the field it names', async () => {
    TestBed.inject(LanguageService).use('ar');
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      draft: { set: (value: unknown) => void };
      save(): Promise<void>;
    };

    page.startNew();
    page.draft.set({ ...filledDraft(), code: 'TAKEN10' });
    fixture.detectChanges();
    const saving = page.save();
    await Promise.resolve();
    http
      .expectOne((r) => r.url.endsWith('/console/platform-coupons') && r.method === 'POST')
      .flush(
        {
          status: 400,
          code: 'VALIDATION_FAILED',
          errors: { code: ['this code is already in use.'] },
        },
        { status: 400, statusText: 'Bad Request' },
      );
    await saving;
    fixture.detectChanges();

    const field = element().querySelector('input[name="code"]')?.closest('mat-form-field');
    // The API answers in English whatever language the console asked for; the console has its own Arabic for it.
    expect(field?.querySelector('.field-error')?.textContent).toContain('كود الخصم مستخدم بالفعل');
    expect(text()).not.toContain('this code is already in use');
  });

  it('shows the funding helper only while there is no reason to show', async () => {
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      save(): Promise<void>;
      draft: { set: (value: unknown) => void };
    };
    const fundingField = (): Element | undefined =>
      [...element().querySelectorAll('mat-form-field')].find((field) =>
        field.querySelector('mat-select[name="funding"]'),
      );

    page.startNew();
    page.draft.set(filledDraft());
    fixture.detectChanges();
    expect(fundingField()?.textContent).toContain(en.platformCoupons.fundingHint);

    const saving = page.save();
    await Promise.resolve();
    http
      .expectOne((r) => r.url.endsWith('/console/platform-coupons') && r.method === 'POST')
      .flush(
        {
          status: 400,
          code: 'VALIDATION_FAILED',
          errors: { funding: ['funding must be Clinic or Platform.'] },
        },
        { status: 400, statusText: 'Bad Request' },
      );
    await saving;
    fixture.detectChanges();

    // One hint per field: the reason takes the helper line's place instead of sitting beside it.
    expect(fundingField()?.querySelector('.field-error')?.textContent).toContain('funding must be Clinic or Platform.');
    expect(fundingField()?.textContent).not.toContain(en.platformCoupons.fundingHint);
  });

  it('still says something when the failure names no field', async () => {
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      save(): Promise<void>;
      draft: { set: (value: unknown) => void };
    };

    page.startNew();
    // Every field the page checks is filled, so this test is about the API's answer and not about the page's own check.
    page.draft.set(filledDraft());
    fixture.detectChanges();
    const saving = page.save();
    await Promise.resolve();

    http
      .expectOne((r) => r.url.endsWith('/console/platform-coupons') && r.method === 'POST')
      .flush({ status: 500, code: 'INTERNAL_ERROR' }, { status: 500, statusText: 'Server Error' });
    await saving;

    expect(toast.error).toHaveBeenCalled();
  });

  // C4: an empty form is answered on the page itself, and no request leaves it.
  it('sends nothing when the form is empty and puts the reason under each field', async () => {
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      save(): Promise<void>;
    };

    page.startNew();
    fixture.detectChanges();
    await page.save();
    await fixture.whenStable();
    fixture.detectChanges();

    // Not a POST, not a PUT: the page refused the form before the API ever saw it.
    http.expectNone(
      (r) => r.url.includes('/console/platform-coupons') && (r.method === 'POST' || r.method === 'PUT'),
    );
    expect(toast.error).not.toHaveBeenCalled();
    // One reason per missing field, under that field, instead of one general sentence.
    expect(text()).toContain(en.platformCoupons.errors.codeRequired);
    expect(text()).toContain(en.platformCoupons.errors.titleArRequired);
    expect(text()).toContain(en.platformCoupons.errors.titleEnRequired);
    expect(text()).toContain(en.platformCoupons.errors.validFromRequired);
    expect(text()).toContain(en.platformCoupons.errors.validToRequired);
  });

  // Point 2 of the review: the page holds a code to the API's own rule before it sends it, so AB, a code in Arabic or
  // one with a space is answered here instead of by the API.
  it('refuses a code the API would refuse, without sending anything', async () => {
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      save(): Promise<void>;
      draft: { set: (value: unknown) => void };
    };

    for (const code of ['AB', 'رمضان', 'A B C']) {
      page.startNew();
      page.draft.set({ ...filledDraft(), code });
      fixture.detectChanges();
      await page.save();
      await fixture.whenStable();
      fixture.detectChanges();

      http.expectNone((r) => r.url.includes('/console/platform-coupons') && (r.method === 'POST' || r.method === 'PUT'));
      const field = element().querySelector('input[name="code"]')?.closest('mat-form-field');
      expect(field?.querySelector('.field-error')?.textContent).toContain(en.validation.couponCode);
    }
  });

  // Point 2 of the review: a code the page accepts is upper-cased before it is checked, the same way it is sent.
  it('accepts a lower-case code and checks it in capitals', async () => {
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      save(): Promise<void>;
      draft: { set: (value: unknown) => void };
    };

    page.startNew();
    page.draft.set({ ...filledDraft(), code: 'ramadan-10' });
    fixture.detectChanges();
    const saving = page.save();
    await Promise.resolve();

    const request = http.expectOne((r) => r.url.endsWith('/console/platform-coupons') && r.method === 'POST');
    expect((request.request.body as { code: string }).code).toBe('RAMADAN-10');
    request.flush({ status: 500, code: 'INTERNAL_ERROR' }, { status: 500, statusText: 'Server Error' });
    await saving;
  });

  // Point 3 of the review: a fixed discount carries the same million the API holds it to.
  it('refuses a fixed discount above a million, without sending anything', async () => {
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      save(): Promise<void>;
      draft: { set: (value: unknown) => void };
    };

    page.startNew();
    page.draft.set({ ...filledDraft(), discountType: 'Fixed', value: 1_000_001 });
    fixture.detectChanges();
    await page.save();
    await fixture.whenStable();
    fixture.detectChanges();

    http.expectNone((r) => r.url.includes('/console/platform-coupons') && (r.method === 'POST' || r.method === 'PUT'));
    const field = element().querySelector('input[name="value"]')?.closest('mat-form-field');
    expect(field?.querySelector('.field-error')?.textContent).toContain(en.platformCoupons.errors.fixedAtMostMillion);
  });

  // The review asked for this one too: an end date before the start date is refused here.
  it('refuses an end date before the start date, without sending anything', async () => {
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      save(): Promise<void>;
      draft: { set: (value: unknown) => void };
    };

    page.startNew();
    page.draft.set({ ...filledDraft(), validFrom: '2027-01-01', validTo: '2026-12-01' });
    fixture.detectChanges();
    await page.save();
    await fixture.whenStable();
    fixture.detectChanges();

    http.expectNone((r) => r.url.includes('/console/platform-coupons') && (r.method === 'POST' || r.method === 'PUT'));
    const field = element().querySelector('input[name="validTo"]')?.closest('mat-form-field');
    expect(field?.querySelector('.field-error')?.textContent).toContain(en.validation.couponDates);
  });
});
