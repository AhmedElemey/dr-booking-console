import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ToastService } from '../../core/http/toast.service';
import { ClinicPage } from './clinic-page';

const CLINIC_ID = '0f8d6a52-1f5e-4c2a-9a3b-5d6e7f809102';

const catalog = [
  {
    key: 'teamManagement',
    nameAr: 'إدارة الفريق',
    nameEn: 'Team management',
    descriptionAr: 'سجلات الفريق',
    descriptionEn: 'The staff records',
    group: 'Organisation',
    available: true,
    defaultEnabled: false,
  },
];

const features = {
  clinicId: CLINIC_ID,
  depositAmountEgp: null,
  features: { teamManagement: { effective: false, hasOverride: false, platform: false } },
};

const emptyPage = { items: [], page: 1, pageSize: 50, totalCount: 0 };

const plan = {
  id: '7c1d3a94-2b6e-4f80-9a11-3c5d7e9f0a12',
  clinicId: CLINIC_ID,
  clinicNameAr: 'عيادة',
  clinicNameEn: 'Smile Care',
  planName: 'Growth',
  amountEgp: 1500,
  period: 'Monthly',
  startsOn: '2026-12-01',
  renewsOn: '2027-01-01',
  status: 'Active',
  note: null,
  due: false,
  dueFlaggedOn: null,
  paymentsCount: 0,
  paidEgp: 0,
  updatedAt: '2026-12-22T10:00:00Z',
};

const payment = {
  id: 'b2f4a1c3-5d6e-4a7b-8c9d-0e1f2a3b4c5d',
  subscriptionId: plan.id,
  amountEgp: 1500,
  paidOn: '2026-12-22',
  method: 'Cash',
  reference: 'R-1',
  note: null,
  recordedByUserId: 'u1',
  recordedBy: 'Sara',
  createdAt: '2026-12-22T10:05:00Z',
};

/** Lets the promises the page awaits run before the next request is expected. */
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** F12.3: the platform's own billing record for a clinic, on the clinic page the admin already has open. */
describe('ClinicPage subscription', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<ClinicPage>;
  let toasts: unknown[];

  beforeEach(() => {
    toasts = [];
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        {
          provide: ToastService,
          useValue: {
            success: (key: string) => toasts.push(key),
            error: (error: unknown) => toasts.push(error),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ClinicPage);
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  /** Opens the page for CLINIC_ID and answers the reads it makes, including the plan and its payments. */
  async function open(
    sub: Record<string, unknown> | null,
    payments: Record<string, unknown>[] = [],
  ): Promise<HTMLElement> {
    fixture.componentRef.setInput('id', CLINIC_ID);
    fixture.detectChanges();
    await tick();

    http.expectOne((r) => r.url.endsWith('/console/feature-catalog')).flush(catalog);
    http.expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`)).flush(features);
    await tick();

    http.expectOne((r) => r.url.includes('/console/audit')).flush(emptyPage);
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}`))
      .flush({ id: CLINIC_ID, nameAr: 'عيادة', nameEn: 'Smile Care', city: 'Cairo' });
    http
      .expectOne((r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.method === 'GET')
      .flush({ ...emptyPage, pageSize: 20 });
    // The plan is its own read, keyed by the clinic in the URL like every other section.
    http.expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/subscription`)).flush(sub);
    await tick();

    if (sub) {
      http
        .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/subscription/payments`))
        .flush(payments);
      await tick();
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  // A clinic nobody has billed yet still has a page, and it says so instead of drawing a blank card.
  it('says the clinic is on no plan and offers the form to set one', async () => {
    const page = await open(null);

    expect(page.textContent).toContain('This clinic is on no plan yet');
    // No plan, no payments: recording one needs something to record it against.
    expect(page.textContent).not.toContain('No payment recorded yet.');
    expect(page.textContent).toContain('Subscription');
  });

  it('shows the plan, its amount and the day it renews', async () => {
    const page = await open(plan);

    const text = page.textContent ?? '';
    expect(text).toContain('Growth');
    expect(text).toContain('1500.00');
    expect(text).toContain('Monthly');
    expect(text).toContain('Renews on 2027-01-01');
    // An active plan offers to cancel, not to put back.
    expect(text).toContain('Cancel the plan');
    expect(text).not.toContain('Put the plan back');
    // The plan's payments are read and the empty state is honest about it.
    expect(text).toContain('No payment recorded yet.');
  });

  it('marks a plan whose renewal day has arrived, and one that was cancelled', async () => {
    const page = await open({ ...plan, due: true, status: 'Cancelled' });

    const text = page.textContent ?? '';
    expect(text).toContain('Due');
    expect(text).toContain('Cancelled');
    // A cancelled plan can be put back, which is the only way it comes back.
    expect(text).toContain('Put the plan back');
  });

  it('saves a plan with the four fields the form holds', async () => {
    const page = await open(null);
    const form = fixture.componentInstance as unknown as {
      planName: { set(v: string): void };
      amountEgp: { set(v: number): void };
      renewsOn: { set(v: string): void };
    };
    // What the admin types into the four fields of the plan form.
    form.planName.set('Growth');
    form.amountEgp.set(1500);
    form.renewsOn.set('2027-01-01');
    fixture.detectChanges();

    const save = Array.from(page.querySelectorAll('.subscription-form button')).find((b) =>
      (b.textContent ?? '').includes('Save changes'),
    ) as HTMLButtonElement;
    save.click();
    await tick();

    const put = http.expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/subscription`));
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({
      planName: 'Growth',
      amountEgp: 1500,
      period: 'Monthly',
      renewsOn: '2027-01-01',
    });
    put.flush({ ...plan });
    await tick();
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/subscription/payments`))
      .flush([]);
    await tick();

    expect(toasts).toContain('subscription.saved');
  });

  it('records a payment against the plan and lists it', async () => {
    const page = await open(plan);
    const form = fixture.componentInstance as unknown as {
      paymentAmount: { set(v: number): void };
      paidOn: { set(v: string): void };
      reference: { set(v: string): void };
    };
    form.paymentAmount.set(1500);
    form.paidOn.set('2026-12-22');
    form.reference.set('R-1');
    fixture.detectChanges();

    const record = Array.from(page.querySelectorAll('.subscription-form button')).find((b) =>
      (b.textContent ?? '').includes('Record the payment'),
    ) as HTMLButtonElement;
    record.click();
    await tick();

    const post = http.expectOne(
      (r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/subscription/payments`) && r.method === 'POST',
    );
    expect(post.request.body).toEqual({
      amountEgp: 1500,
      paidOn: '2026-12-22',
      method: 'Cash',
      reference: 'R-1',
    });
    post.flush({ ...plan, paymentsCount: 1, paidEgp: 1500, renewsOn: '2027-02-01' });
    await tick();

    http
      .expectOne(
        (r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/subscription/payments`) && r.method === 'GET',
      )
      .flush([payment]);
    await tick();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(toasts).toContain('subscription.paymentRecorded');
    expect(text).toContain('R-1');
    expect(text).toContain('Sara');
    // The renewal moved forward, which is what the payment bought.
    expect(text).toContain('Renews on 2027-02-01');
  });

  // The plan is not the page: a console whose subscription read fails still shows the switches and the team.
  it('keeps the rest of the page when the plan cannot be read', async () => {
    fixture.componentRef.setInput('id', CLINIC_ID);
    fixture.detectChanges();
    await tick();
    http.expectOne((r) => r.url.endsWith('/console/feature-catalog')).flush(catalog);
    http.expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`)).flush(features);
    await tick();
    http.expectOne((r) => r.url.includes('/console/audit')).flush(emptyPage);
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}`))
      .flush({ id: CLINIC_ID, nameAr: 'عيادة', nameEn: 'Smile Care', city: 'Cairo' });
    http
      .expectOne((r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.method === 'GET')
      .flush({ ...emptyPage, pageSize: 20 });
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/subscription`))
      .error(new ProgressEvent('error'), { status: 500, statusText: 'Server Error' });
    await tick();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Smile Care');
    expect(text).toContain('This clinic is on no plan yet');
    expect(toasts.length).toBe(1);
  });
});
