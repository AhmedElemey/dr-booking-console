import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ToastService } from '../../core/http/toast.service';
import { ClinicPage } from './clinic-page';

const CLINIC_ID = 'clinic-smile';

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
  {
    key: 'reports',
    nameAr: 'التقارير',
    nameEn: 'Reports',
    descriptionAr: 'تقارير العيادة',
    descriptionEn: 'The clinic reports',
    group: 'Insight',
    available: true,
    defaultEnabled: true,
  },
  {
    key: 'onlinePayments',
    nameAr: 'الدفع الإلكتروني',
    nameEn: 'Online payments',
    descriptionAr: 'دفع رسوم الكشف',
    descriptionEn: 'Collect consultation fees online',
    group: 'Payments',
    available: true,
    defaultEnabled: false,
  },
];

const features = {
  clinicId: CLINIC_ID,
  depositAmountEgp: null,
  features: {
    teamManagement: { effective: false, hasOverride: false, platform: false },
    reports: { effective: true, hasOverride: false, platform: false },
    onlinePayments: { effective: false, hasOverride: false, platform: true },
  },
};

const emptyPage = { items: [], page: 1, pageSize: 50, totalCount: 0 };

/** Lets the promises the page awaits run before the next request is expected. */
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** The page is the platform admin's: the switches have to load for the clinic in the URL, not for nothing. */
describe('ClinicPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<ClinicPage>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: { success: () => undefined, error: () => undefined } },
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

  /** Opens the page for CLINIC_ID and answers the four calls it makes. */
  async function open(): Promise<HTMLElement> {
    fixture.componentRef.setInput('id', CLINIC_ID);
    fixture.detectChanges();
    await tick();

    // The catalog and this clinic's switches are asked for with the id from the URL. That is the bug this guards.
    http.expectOne((r) => r.url.endsWith('/console/feature-catalog')).flush(catalog);
    http.expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`)).flush(features);
    await tick();

    http.expectOne((r) => r.url.includes('/console/audit')).flush(emptyPage);
    http
      .expectOne((r) => r.url.endsWith('/console/clinics') && r.params.get('page') === '1')
      .flush({
        items: [{ id: CLINIC_ID, nameAr: 'عيادة', nameEn: 'Smile Care', city: 'Cairo' }],
        page: 1,
        pageSize: 100,
        totalCount: 1,
      });
    await tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('asks for the clinic in the URL and renders every key with its state', async () => {
    const page = await open();

    const text = page.textContent ?? '';
    expect(text).toContain('Team management');
    expect(text).toContain('Reports');
    expect(text).toContain('Off');
    expect(text).toContain('On');
    // The group headings are the catalog's own names, translated.
    expect(text).toContain('Organisation');
    expect(text).toContain('Insight');
    expect(page.querySelectorAll('.feature-row').length).toBe(3);
  });

  it('sends the override for one key and reloads the audit', async () => {
    const page = await open();

    const rows = page.querySelectorAll('.feature-row');
    const teamRow = rows[0] as HTMLElement;
    const turnOn = Array.from(teamRow.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Turn on'),
    ) as HTMLButtonElement | undefined;
    expect(turnOn).toBeTruthy();
    turnOn!.click();
    fixture.detectChanges();

    const put = http.expectOne(
      (r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`) && r.method === 'PUT',
    );
    expect(put.request.body).toEqual({ features: { teamManagement: true } });
    put.flush({
      ...features,
      features: { ...features.features, teamManagement: { effective: true, hasOverride: true } },
    });
    await tick();

    // Saving refreshes the audit trail, so the page shows the change it just made.
    http.expectOne((r) => r.url.includes('/console/audit')).flush(emptyPage);
    await tick();
    fixture.detectChanges();

    expect(page.textContent).toContain('set for this clinic');
  });

  // Seven keys answer for the whole deployment and the API refuses an override for them: a switch there is a lie.
  it('shows a platform key read-only, with the marker and no switches', async () => {
    const page = await open();

    const row = Array.from(page.querySelectorAll('.feature-row')).find((r) =>
      (r.textContent ?? '').includes('Online payments'),
    ) as HTMLElement;
    expect(row).toBeTruthy();

    expect(row.querySelectorAll('button').length).toBe(0);
    expect(row.querySelector('.platform-chip')?.textContent).toContain('Platform');
    expect(row.textContent).toContain('Set for the whole platform');
  });

  it('never sends a platform key, even if something calls the switch', async () => {
    const page = await open();

    const page_ = fixture.componentInstance as unknown as {
      setOverride: (key: string, value: boolean | null) => Promise<void>;
    };
    await page_.setOverride('onlinePayments', true);
    fixture.detectChanges();

    // No PUT at all: the request the API would refuse is never made.
    http.expectNone(
      (r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`) && r.method === 'PUT',
    );
    expect(page.textContent).toContain('Online payments');
  });
});
