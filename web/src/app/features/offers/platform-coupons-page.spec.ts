import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PlatformCoupon } from '../../core/api/models';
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

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => element().textContent ?? '';

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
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
  // Item 13: a coupon the platform runs for a patient who has never booked. The flag travels with the coupon, and an
  // edit that does not touch the box sends what the coupon already had.
  it('sends the first-booking flag, and only when the box is ticked', async () => {
    await settle();
    const page = fixture.componentInstance as unknown as {
      startNew(): void;
      startEdit(coupon: PlatformCoupon): void;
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
});
