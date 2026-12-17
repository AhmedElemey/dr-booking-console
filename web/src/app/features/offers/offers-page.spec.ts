import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HomeOfferRow } from '../../core/api/models';
import { ToastService } from '../../core/http/toast.service';
import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { cairoDate, cairoDayBoundary, OffersPage } from './offers-page';

const offer: HomeOfferRow = {
  id: 'offer-1',
  couponId: 'coupon-1',
  clinicId: 'clinic-1',
  clinicNameAr: 'عيادة',
  clinicNameEn: 'Smile Care',
  clinicSlug: 'smile-care',
  code: 'WELCOME10',
  titleAr: 'خصم',
  titleEn: 'Welcome discount',
  discountType: 'Percent',
  value: 10,
  maxDiscountEgp: null,
  validFrom: '2026-12-01',
  validTo: '2027-01-31',
  isActive: true,
  state: 'Pending',
  sortOrder: 0,
  startsAt: null,
  endsAt: null,
  bannerUrl: null,
  createdAt: '2026-12-17T00:00:00Z',
  decidedBy: null,
  decidedAt: null,
};

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('OffersPage', () => {
  let fixture: ComponentFixture<OffersPage>;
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
    fixture = TestBed.createComponent(OffersPage);
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
    http
      .expectOne((request) => request.url.includes('/console/offers'))
      .flush({ items: [offer], totalCount: 1, page: 1, pageSize: 20 });
    await tick();
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('lists a clinic offer with the clinic, the code and its state', () => {
    expect(text()).toContain('WELCOME10');
    expect(text()).toContain('Smile Care');
    expect(text()).toContain('Waiting for approval');
  });

  it('approving a waiting offer asks the API and shows it on the home screen', async () => {
    const approve = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((button) => (button.textContent ?? '').includes('Approve'));
    expect(approve).toBeDefined();
    approve!.click();

    http
      .expectOne((request) => request.url.endsWith('/console/offers/offer-1/approve'))
      .flush({ ...offer, state: 'Approved', decidedBy: 'admin@console.test' });
    await tick();
    fixture.detectChanges();

    expect(text()).toContain('On the home screen');
    expect(text()).toContain('admin@console.test');
    expect(toast.success).toHaveBeenCalled();
  });

  it('the state filter asks for one state only', async () => {
    const select = fixture.componentInstance as unknown as {
      stateChanged: (state: string) => void;
    };
    select.stateChanged('Pending');

    const request = http.expectOne(
      (r) => r.url.includes('/console/offers') && r.params.get('state') === 'Pending',
    );
    request.flush({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    await tick();
    fixture.detectChanges();

    expect(text()).toContain('No offers in this state yet');
  });
});

describe('cairoDayBoundary', () => {
  it('turns a Cairo day into the UTC instants the API stores', () => {
    // Cairo is two hours ahead in winter: the day starts at 22:00 UTC the evening before and ends at 21:59:59 UTC.
    expect(cairoDayBoundary('2026-12-31', 'start')).toBe('2026-12-30T22:00:00.000Z');
    expect(cairoDayBoundary('2026-12-31', 'end')).toBe('2026-12-31T21:59:59.000Z');
  });

  it('follows summer time, when Cairo is three hours ahead', () => {
    expect(cairoDayBoundary('2027-07-01', 'start')).toBe('2027-06-30T21:00:00.000Z');
    expect(cairoDayBoundary('2027-07-01', 'end')).toBe('2027-07-01T20:59:59.000Z');
  });

  it('reads a stored instant back as its Cairo day', () => {
    expect(cairoDate('2026-12-30T22:00:00.000Z')).toBe('2026-12-31');
    expect(cairoDate('2026-12-31T21:59:59.000Z')).toBe('2026-12-31');
  });
});
