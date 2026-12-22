import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import en from '../../../../public/i18n/en.json';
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

  // Item 11: a refused coupon used to answer with one generic toast, so the supervisor never learned which field the
  // API refused. Each reason now sits under its own field, and only a failure with no field to sit under is a toast.
  it('shows the API reason under the field it names', async () => {
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      draft: { code: string };
      save(): Promise<void>;
    };

    page.startNew();
    fixture.detectChanges();
    page.draft.code = 'AB';
    const saving = page.save();
    await Promise.resolve();

    const request = http.expectOne((r) => r.url.endsWith('/console/platform-coupons') && r.method === 'POST');
    request.flush(
      {
        status: 400,
        code: 'VALIDATION_FAILED',
        errors: { code: ['code must be 3-20 characters: letters A-Z, digits and hyphens.'] },
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await saving;
    fixture.detectChanges();

    // The search box is the first form field on the page, so the field the reason
    // belongs to is found from the input the API named, not by position.
    const field = element().querySelector('input[name="code"]')?.closest('mat-form-field');
    // The console's own sentence for this refusal, not the API's: it is the same in both languages now.
    expect(text()).toContain('A coupon code is 3-20 characters');
    expect(field?.querySelector('.field-error')?.textContent).toContain('A coupon code is 3-20 characters');
    // The reason is under the field, so the generic toast does not repeat it.
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('shows the reason in the console language, under the field it names', async () => {
    TestBed.inject(LanguageService).use('ar');
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      draft: { code: string };
      save(): Promise<void>;
    };

    page.startNew();
    fixture.detectChanges();
    page.draft.code = 'AB';
    const saving = page.save();
    await Promise.resolve();
    http
      .expectOne((r) => r.url.endsWith('/console/platform-coupons') && r.method === 'POST')
      .flush(
        {
          status: 400,
          code: 'VALIDATION_FAILED',
          errors: { code: ['code must be 3-20 characters: letters A-Z, digits and hyphens.'] },
        },
        { status: 400, statusText: 'Bad Request' },
      );
    await saving;
    fixture.detectChanges();

    const field = element().querySelector('input[name="code"]')?.closest('mat-form-field');
    // The API answers in English whatever language the console asked for; the console has its own Arabic for it.
    expect(field?.querySelector('.field-error')?.textContent).toContain('كود الخصم من 3 إلى 20 حرفًا');
    expect(text()).not.toContain('code must be 3-20 characters');
  });

  it('shows the funding helper only while there is no reason to show', async () => {
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      save(): Promise<void>;
    };
    const fundingField = (): Element | undefined =>
      [...element().querySelectorAll('mat-form-field')].find((field) =>
        field.querySelector('mat-select[name="funding"]'),
      );

    page.startNew();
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
    };

    page.startNew();
    fixture.detectChanges();
    const saving = page.save();
    await Promise.resolve();

    http
      .expectOne((r) => r.url.endsWith('/console/platform-coupons') && r.method === 'POST')
      .flush({ status: 500, code: 'INTERNAL_ERROR' }, { status: 500, statusText: 'Server Error' });
    await saving;

    expect(toast.error).toHaveBeenCalled();
  });
});
