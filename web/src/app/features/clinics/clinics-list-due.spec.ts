import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ToastService } from '../../core/http/toast.service';
import { ClinicsList } from './clinics-list';

const clinic = {
  id: 'clinic-1',
  nameAr: 'عيادة',
  nameEn: 'Clinic',
  slug: 'clinic',
  region: 'Cairo',
  addressAr: 'شارع',
  addressEn: 'Street',
  city: 'Cairo',
  latitude: null,
  longitude: null,
  phone: '+20222222222',
  timezone: 'Africa/Cairo',
  isActive: true,
  showPrices: true,
  logoUrl: null,
  coverImageUrl: null,
};

const due = {
  id: 'sub-1',
  clinicId: 'clinic-1',
  clinicNameAr: 'عيادة',
  clinicNameEn: 'Noor Clinic',
  planName: 'Basic',
  amountEgp: 500,
  period: 'Monthly',
  startsOn: '2026-11-01',
  renewsOn: '2026-12-01',
  status: 'Active',
  note: null,
  due: true,
  dueFlaggedOn: '2026-12-01',
  paymentsCount: 0,
  paidEgp: 0,
  updatedAt: '2026-12-01T09:00:00Z',
};


// The renewals due beside the clinics list (F12.3, Dec 22, 2026): what the platform is owed now, drawn from the due
// endpoint, and nothing at all when every plan is paid up. Nothing here suspends a clinic.
describe('ClinicsList renewals due', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<ClinicsList>;

  // The due rows arrive on their own promise, and the signal they set reaches the DOM on the next change detection.
  // One setTimeout(0) was enough on a quiet machine and not on a loaded one, which is how main went red on 2f5a9b6d:
  // the test drew the page before the rows were in, so .due-card was not there yet.
  const settle = async (): Promise<void> => {
    for (let turn = 0; turn < 5; turn += 1) {
      await Promise.resolve();
    }
    fixture.detectChanges();
  };

  const mount = async (dueRows: unknown[]): Promise<void> => {
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: { success: () => undefined, error: () => undefined } },
      ],
    });
    fixture = TestBed.createComponent(ClinicsList);
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
    http
      .expectOne((request) => request.url.includes('/console/clinics'))
      .flush({ items: [clinic], totalCount: 1, page: 1, pageSize: 20 });
    http
      .expectOne((request) => request.url.includes('/console/subscriptions/due'))
      .flush({ items: dueRows, page: 1, pageSize: 50, totalCount: dueRows.length });
    await settle();
  };

  const dueSection = (): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('.due-card');

  it('names the clinic, the plan, the amount and the renewal day', async () => {
    await mount([due]);

    const section = dueSection();
    expect(section).toBeTruthy();
    const text = section!.textContent ?? '';
    expect(text).toContain('Noor Clinic');
    expect(text).toContain('Basic');
    expect(text).toContain('500.00');
    expect(text).toContain('2026-12-01');
    // The clinic's name is the link to its own page, where the plan is paid or corrected.
    expect(section!.querySelector('a')?.textContent).toContain('Noor Clinic');
  });

  it('draws nothing when every plan is paid up', async () => {
    await mount([]);

    expect(dueSection()).toBeNull();
  });
});
