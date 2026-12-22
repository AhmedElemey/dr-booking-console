import { formatDate, registerLocaleData } from '@angular/common';
import localeAr from '@angular/common/locales/ar';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';

import { Clinic, ClinicReportRow } from '../../core/api/models';
import { LanguageService } from '../../core/i18n/language.service';
import { ToastService } from '../../core/http/toast.service';
import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ReportsPage } from './reports-page';

// The console's bootstrap registers the Arabic locale (main.ts); a test that reads a date in Arabic needs it too.
registerLocaleData(localeAr);

const clinic: Clinic = {
  id: 'clinic-1',
  nameAr: 'عيادة سمايل',
  nameEn: 'Smile Care',
  slug: 'smile-care',
  region: 'Cairo',
  addressAr: 'عنوان',
  addressEn: 'Address',
  city: 'Cairo',
  latitude: null,
  longitude: null,
  phone: '+20221234567',
  timezone: 'Africa/Cairo',
  isActive: true,
  showPrices: true,
  logoUrl: null,
  coverImageUrl: null,
};

const report: ClinicReportRow = {
  id: 'report-1',
  clinicId: 'clinic-1',
  clinicNameAr: 'عيادة سمايل',
  clinicNameEn: 'Smile Care',
  clinicSlug: 'smile-care',
  patientName: 'Hala Samir',
  patientPhone: '+201000000001',
  reason: 'StaffTreatment',
  details: 'الاستقبال اتكلم بشكل وحش',
  status: 'New',
  weekStart: '2026-12-19',
  createdAt: '2026-12-20T09:00:00Z',
  handledByPlatformAdminId: null,
  handledBy: null,
  handledAt: null,
  internalNote: null,
};

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('ReportsPage', () => {
  let fixture: ComponentFixture<ReportsPage>;
  let http: HttpTestingController;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let closed: { status: string; note: string | null } | null = null;
  const dialog = { open: vi.fn(() => ({ afterClosed: () => of(closed) })) };

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  /** The three calls the page makes when it opens: the clinic filter's list, the counts and the first page. */
  const flushOpen = async (rows: ClinicReportRow[] = [report]): Promise<void> => {
    http
      .expectOne((request) => request.url.endsWith('/console/clinics'))
      .flush({ items: [clinic], totalCount: 1, page: 1, pageSize: 100 });
    http
      .expectOne((request) => request.url.endsWith('/console/reports/counts'))
      .flush({ new: 1, reviewed: 0, closed: 0, total: 1 });
    http
      .expectOne((request) => request.url.endsWith('/console/reports'))
      .flush({ items: rows, totalCount: rows.length, page: 1, pageSize: 20 });
    await tick();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    closed = null;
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
    fixture = TestBed.createComponent(ReportsPage);
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
    await flushOpen();
  });

  afterEach(() => http.verify());

  it('reads the reports with who reported them, and the new counter beside the title', () => {
    // The clinic and the reason come from the report; the patient is named here and nowhere else.
    expect(text()).toContain('Smile Care');
    expect(text()).toContain('Bad treatment from the desk or the staff');
    expect(text()).toContain('Hala Samir');
    expect(text()).toContain('+201000000001');
    expect(text()).toContain('1 new');
  });

  it('moves a report to closed with the console note and reloads the counter', async () => {
    closed = { status: 'Closed', note: 'اتكلمنا مع العيادة' };
    const page = fixture.componentInstance as unknown as {
      move: (row: ClinicReportRow, status: string) => Promise<void>;
    };

    // The move waits on the API, so it is started and its two requests are answered in turn.
    const moving = page.move(report, 'Closed');
    await tick();

    const moved = http.expectOne((request) => request.url.includes('/reports/report-1/status'));
    expect(moved.request.method).toBe('POST');
    expect(moved.request.body).toEqual({ status: 'Closed', note: 'اتكلمنا مع العيادة' });
    moved.flush({ ...report, status: 'Closed', internalNote: 'اتكلمنا مع العيادة', handledBy: 'admin@drbooking.test' });
    await tick();

    http
      .expectOne((request) => request.url.endsWith('/console/reports/counts'))
      .flush({ new: 0, reviewed: 0, closed: 1, total: 1 });
    await moving;
    fixture.detectChanges();

    expect(toast.success).toHaveBeenCalledWith('reports.statusSaved');
    expect(text()).toContain('Closed');
    expect(text()).toContain('Internal note: اتكلمنا مع العيادة');
  });

  it('asks the API for one state only when the filter changes', async () => {
    // The page's own handler is what the template calls, so the request it makes carries the state.
    const page = fixture.componentInstance as unknown as { stateChanged: (value: string) => void };
    page.stateChanged('New');
    await tick();
    fixture.detectChanges();

    const filtered = http.expectOne(
      (request) => request.url.endsWith('/console/reports') && request.params.get('status') === 'New',
    );
    filtered.flush({ items: [report], totalCount: 1, page: 1, pageSize: 20 });
    http
      .expectOne((request) => request.url.endsWith('/console/reports/counts'))
      .flush({ new: 1, reviewed: 0, closed: 0, total: 1 });
    await tick();
    fixture.detectChanges();

    expect(text()).toContain('Hala Samir');
  });

  // Item 12: the report's own date and the week it covers read in the console's language, like every other date here.
  it('reads the report date and its week through the console date format', async () => {
    const languages = TestBed.inject(LanguageService);
    languages.use('ar');
    fixture.detectChanges();

    // The week reads as a written date, not the ISO string the API sent.
    expect(text()).not.toContain('2026-12-19');
    // Both dates are the console's own format for the language on screen, not the browser's en-US default.
    expect(text()).toContain(formatDate(report.weekStart, 'mediumDate', 'ar'));
    expect(text()).toContain(formatDate(report.createdAt, 'short', 'ar'));
    expect(text()).not.toContain(formatDate(report.createdAt, 'short', 'en-US'));
  });
});
