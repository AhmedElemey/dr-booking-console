import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ToastService } from '../../core/http/toast.service';
import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { PlatformSettlementPage } from './platform-settlement-page';

const row = {
  couponId: 'c1',
  code: 'PLATFORM10',
  titleAr: 'خصم المنصة',
  titleEn: 'Platform offer',
  clinicId: 'clinic-1',
  clinicNameAr: 'عيادة',
  clinicNameEn: 'Smile Care',
  redemptions: 2,
  discountEgp: 60,
};

describe('PlatformSettlementPage', () => {
  let fixture: ComponentFixture<PlatformSettlementPage>;
  let http: HttpTestingController;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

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
    fixture = TestBed.createComponent(PlatformSettlementPage);
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
    await Promise.resolve();
  });

  afterEach(() => http.verify());

  it('reads the platform bill for the days it asks for and shows the total', async () => {
    const request = http.expectOne((r) => r.url.includes('/console/platform-coupons/settlement'));
    // The range travels with the request, so the console never shows a different window than it asked for.
    expect(request.request.params.get('from')).toBeTruthy();
    expect(request.request.params.get('to')).toBeTruthy();
    request.flush({ from: '2026-11-17', to: '2026-12-17', rows: [row], redemptions: 2, discountEgp: 60 });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).toContain('PLATFORM10');
    expect(text()).toContain('Smile Care');
    expect(text()).toContain('60.00');
    // The clinic's own coupons are not part of this bill, and the page says so in its subtitle.
    // Only completed visits are on this bill, and the page says so.
    expect(text()).toContain('on completed visits');
  });

  it('says so when nothing was used in the range', async () => {
    http
      .expectOne((r) => r.url.includes('/console/platform-coupons/settlement'))
      .flush({ from: '2026-11-17', to: '2026-12-17', rows: [], redemptions: 0, discountEgp: 0 });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).toContain('No completed visit used a platform coupon in these days');
  });

  // Item 11: a period the API refuses now says which end is wrong, under that field, instead of one generic toast.
  it('shows the refusal under the field of the period it names', async () => {
    http
      .expectOne((r) => r.url.includes('/console/platform-coupons/settlement'))
      .flush(
        {
          status: 400,
          code: 'VALIDATION_FAILED',
          errors: { to: ['to must not be before from.'] },
        },
        { status: 400, statusText: 'Bad Request' },
      );
    await fixture.whenStable();
    fixture.detectChanges();

    const fields = [...(fixture.nativeElement as HTMLElement).querySelectorAll('mat-form-field')];
    const toField = fields[1];
    // The console's own sentence for it, not the API's: the same refusal reads the same in both languages now.
    expect(toField.querySelector('.field-error')?.textContent).toContain(
      'The end date cannot be before the start date.',
    );
    expect(toast.error).not.toHaveBeenCalled();
  });
});
