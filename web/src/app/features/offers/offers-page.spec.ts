import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';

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
  decisionNote: null,
};

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('OffersPage', () => {
  let fixture: ComponentFixture<OffersPage>;
  let http: HttpTestingController;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let closed: string | null = null;
  const dialog = { open: vi.fn(() => ({ afterClosed: () => of(closed) })) };

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(async () => {
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        { provide: MatDialog, useValue: dialog },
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

  it('hiding an offer asks for a reason first and sends it with the request', async () => {
    closed = 'The photo is too small to read.';
    const hide = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((button) => (button.textContent ?? '').includes('Hide'));
    expect(hide).toBeDefined();
    hide!.click();
    await tick();

    expect(dialog.open).toHaveBeenCalled();
    const request = http.expectOne((r) => r.url.endsWith('/console/offers/offer-1/hide'));
    expect(request.request.body).toEqual({ note: 'The photo is too small to read.' });
    request.flush({ ...offer, state: 'Hidden', decisionNote: 'The photo is too small to read.' });
    await tick();
    fixture.detectChanges();

    expect(text()).toContain('Why it was hidden: The photo is too small to read.');
  });

  it('a reason the console cancels sends nothing', async () => {
    closed = null;
    const hide = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((button) => (button.textContent ?? '').includes('Hide'));
    hide!.click();
    await tick();

    // No request goes out, so http.verify() in afterEach stays clean and nothing was hidden.
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('picks a picture for the offer and uploads it as multipart', async () => {
    const page = fixture.componentInstance as unknown as {
      pickBanner: (o: HomeOfferRow) => void;
      uploadBanner: (e: Event) => void;
    };
    page.pickBanner(offer);

    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'banner.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { value: [file] });
    page.uploadBanner({ target: input } as unknown as Event);
    await tick();

    const request = http.expectOne((r) => r.url.endsWith('/console/offers/offer-1/banner'));
    expect(request.request.method).toBe('POST');
    expect((request.request.body as FormData).get('file')).toBeInstanceOf(File);
    request.flush({ offerId: 'offer-1', bannerUrl: 'https://api.test/uploads/offers/x.png' });
    http
      .expectOne((r) => r.url.includes('/console/offers') && r.method === 'GET')
      .flush({
        items: [{ ...offer, bannerUrl: 'https://api.test/uploads/offers/x.png' }],
        totalCount: 1,
        page: 1,
        pageSize: 20,
      });
    await tick();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('img.offer-banner')).toBeTruthy();
    expect(toast.success).toHaveBeenCalledWith('offers.bannerSaved');
  });

  it('says what the picture should look like and crops it to 16:9', () => {
    // The hint sits with the picker, so the console knows the shape before choosing a file.
    expect(text()).toContain('Best at 16:9, up to 2 MB.');

    // A fixed 16:9 box with the picture covering it, so a tall upload cannot stretch the row.
    const styles = (OffersPage as unknown as { ɵcmp: { styles: string[] } }).ɵcmp.styles.join('\n');
    expect(styles).toContain('aspect-ratio');
    expect(styles).toContain('object-fit: cover');
  });

  it('refuses a picture over 2 MB before it leaves the browser', async () => {
    const page = fixture.componentInstance as unknown as {
      pickBanner: (o: HomeOfferRow) => void;
      uploadBanner: (e: Event) => void;
    };
    page.pickBanner(offer);

    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type="file"]')!;
    const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { value: [big] });
    page.uploadBanner({ target: input } as unknown as Event);
    await tick();

    // No request goes out, so http.verify() stays clean.
    expect(toast.error).toHaveBeenCalledWith('offers.bannerTooBig');
  });

  it('removing the picture clears it and says so', async () => {
    const page = fixture.componentInstance as unknown as { removeBanner: (o: HomeOfferRow) => void };
    page.removeBanner(offer);

    http
      .expectOne((r) => r.url.endsWith('/console/offers/offer-1/banner') && r.method === 'DELETE')
      .flush({ offerId: 'offer-1', bannerUrl: null });
    http
      .expectOne((r) => r.url.includes('/console/offers') && r.method === 'GET')
      .flush({ items: [offer], totalCount: 1, page: 1, pageSize: 20 });
    await tick();

    expect(toast.success).toHaveBeenCalledWith('offers.bannerRemoved');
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

describe('OffersPage ordering', () => {
  let fixture: ComponentFixture<OffersPage>;
  let http: HttpTestingController;

  const row = (id: string, code: string, sortOrder: number): HomeOfferRow => ({
    ...offer,
    id,
    couponId: `coupon-${id}`,
    code,
    state: 'Approved',
    sortOrder,
  });

  const codes = (): string[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.offer-code')).map(
      (node) => (node.textContent ?? '').trim(),
    );

  const page = (component: OffersPage): { move: (offer: HomeOfferRow, direction: -1 | 1) => Promise<void> } =>
    component as unknown as { move: (offer: HomeOfferRow, direction: -1 | 1) => Promise<void> };

  async function load(rows: HomeOfferRow[]): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(OffersPage);
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
    http
      .expectOne((request) => request.url.includes('/console/offers'))
      .flush({ items: rows, totalCount: rows.length, page: 1, pageSize: 20 });
    await tick();
    fixture.detectChanges();
  }

  it('moves an offer up past its neighbour by swapping the two positions', async () => {
    await load([row('a', 'AAA', 10), row('b', 'BBB', 20)]);

    const moving = page(fixture.componentInstance);
    const request = moving.move(row('b', 'BBB', 20), -1);
    // Both positions are sent, so the pair changes places rather than one number drifting.
    http
      .expectOne((r) => r.url.endsWith('/console/offers/b/order'))
      .flush({ ...row('b', 'BBB', 10) });
    // The second position is sent once the first has landed.
    await tick();
    http
      .expectOne((r) => r.url.endsWith('/console/offers/a/order'))
      .flush({ ...row('a', 'AAA', 20) });
    await request;
    fixture.detectChanges();

    expect(codes()).toEqual(['BBB', 'AAA']);
  });

  it('pushes the neighbour down when both share an order and the offer moves up', async () => {
    await load([row('a', 'AAA', 0), row('b', 'BBB', 0)]);

    const moving = page(fixture.componentInstance);
    const request = moving.move(row('b', 'BBB', 0), -1);
    const sent = http.expectOne((r) => r.url.endsWith('/console/offers/a/order'));
    expect(sent.request.body).toEqual({ sortOrder: 1 });
    sent.flush({ ...row('a', 'AAA', 1) });
    await request;
    fixture.detectChanges();

    expect(codes()).toEqual(['BBB', 'AAA']);
  });

  it('pushes the offer itself down when both share an order and it moves down', async () => {
    await load([row('a', 'AAA', 0), row('b', 'BBB', 0)]);

    const moving = page(fixture.componentInstance);
    const request = moving.move(row('a', 'AAA', 0), 1);
    const sent = http.expectOne((r) => r.url.endsWith('/console/offers/a/order'));
    expect(sent.request.body).toEqual({ sortOrder: 1 });
    sent.flush({ ...row('a', 'AAA', 1) });
    await request;
    fixture.detectChanges();

    expect(codes()).toEqual(['BBB', 'AAA']);
  });
});
