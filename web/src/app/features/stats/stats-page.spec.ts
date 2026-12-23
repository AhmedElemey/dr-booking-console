import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { StatsPage } from './stats-page';

// The platform's numbers page (F11). It reads one endpoint and shows what it answered: the totals, the per-clinic
// table, and zeros with an empty state when the range holds nothing.
describe('StatsPage', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<StatsPage>>;
  let http: HttpTestingController;

  const tick = () => new Promise<void>((resolve) => setTimeout(resolve));

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const answer = {
    from: '2026-11-24',
    to: '2026-12-23',
    totals: {
      bookingsCreated: 12,
      completed: 7,
      cancelledByPatient: 2,
      cancelledByClinic: 1,
      noShow: 2,
      noShowRate: 0.2222,
      clinicsWithBookings: 2,
      newPatients: 5,
      publishedDoctorsNow: 9,
    },
    clinics: [
      {
        clinicId: 'clinic-1',
        nameAr: 'عيادة سمايل',
        nameEn: 'Smile Care',
        bookingsCreated: 8,
        completed: 5,
        cancelledByPatient: 1,
        cancelledByClinic: 1,
        noShow: 1,
        noShowRate: 0.1667,
      },
      {
        clinicId: 'clinic-2',
        nameAr: 'عيادة النور',
        nameEn: 'Al Nour',
        bookingsCreated: 4,
        completed: 2,
        cancelledByPatient: 1,
        cancelledByClinic: 0,
        noShow: 1,
        noShowRate: 0.3333,
      },
    ],
  };

  const empty = {
    from: '2020-01-01',
    to: '2020-01-31',
    totals: {
      bookingsCreated: 0,
      completed: 0,
      cancelledByPatient: 0,
      cancelledByClinic: 0,
      noShow: 0,
      noShowRate: 0,
      clinicsWithBookings: 0,
      newPatients: 0,
      publishedDoctorsNow: 0,
    },
    clinics: [],
  };

  /** The one call the page makes when it opens, answered with the payload the test hands it. */
  const flushOpen = async (payload: object = answer): Promise<void> => {
    const request = http.expectOne((r) => r.url.endsWith('/console/stats'));
    expect(request.request.params.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(request.request.params.get('to')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    request.flush(payload);
    await tick();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [...provideTestApi(), ...provideTestTranslations('en'), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(StatsPage);
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks for the last thirty days by default and shows the totals and every clinic', async () => {
    await flushOpen();

    const page = fixture.componentInstance as unknown as { from: () => string; to: () => string };
    const days = (Date.parse(`${page.to()}T00:00:00Z`) - Date.parse(`${page.from()}T00:00:00Z`)) / 86_400_000;
    expect(days).toBe(29);

    expect(text()).toContain('12');
    expect(text()).toContain('7');
    expect(text()).toContain('22.2%');
    expect(text()).toContain('Smile Care');
    expect(text()).toContain('Al Nour');
    expect(text()).toContain('16.7%');
  });

  it('shows zeros and an empty state when the range holds nothing', async () => {
    await flushOpen(empty);

    expect(text()).toContain('No bookings in this range');
    expect(text()).not.toContain('Smile Care');
    const values = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.figure-value')).map(
      (node) => node.textContent?.trim(),
    );
    // Nine figures, and every one of them is zero or the rate's zero.
    expect(values).toHaveLength(9);
    expect(values.filter((value) => value === '0')).toHaveLength(8);
    expect(values).toContain('0.0%');
  });

  it('drops the figures when a load fails instead of leaving the old ones on screen', async () => {
    await flushOpen();
    expect(text()).toContain('Smile Care');

    const page = fixture.componentInstance as unknown as { toChanged: (value: string) => void };
    page.toChanged('2026-12-22');
    await tick();
    const second = http.expectOne((r) => r.url.endsWith('/console/stats'));
    second.flush({ code: 'INTERNAL_ERROR' }, { status: 500, statusText: 'Server Error' });
    await tick();
    fixture.detectChanges();

    // Nothing of the old answer is left: no clinic row, and no figure at all. The empty state belongs to an answer,
    // and there is no answer, so the page shows the header and the two dates and nothing else.
    expect(text()).not.toContain('Smile Care');
    expect(text()).not.toContain('Al Nour');
    const figures = (fixture.nativeElement as HTMLElement).querySelectorAll('.figure-value');
    expect(figures).toHaveLength(0);
  });

  it('does not ask for a range that runs backwards, and says why', async () => {
    await flushOpen();

    const page = fixture.componentInstance as unknown as { fromChanged: (value: string) => void };
    page.fromChanged('2027-01-05');
    await tick();
    fixture.detectChanges();

    // No request: the page refuses the range before it reaches the API.
    http.expectNone((r) => r.url.endsWith('/console/stats'));
    expect(text()).toContain('The start date must be on or before the end date.');
    expect(text()).not.toContain('Smile Care');
  });

  it('does not ask for a range longer than a year, and says why', async () => {
    await flushOpen();

    const page = fixture.componentInstance as unknown as { fromChanged: (value: string) => void };
    page.fromChanged('2024-01-01');
    await tick();
    fixture.detectChanges();

    http.expectNone((r) => r.url.endsWith('/console/stats'));
    expect(text()).toContain('The range can cover at most 366 days. Narrow it and try again.');
    expect(text()).not.toContain('Smile Care');
  });

  it('refetches when the range changes', async () => {
    await flushOpen();

    const page = fixture.componentInstance as unknown as {
      fromChanged: (value: string) => void;
      toChanged: (value: string) => void;
    };
    page.fromChanged('2026-12-01');
    await tick();
    const second = http.expectOne((r) => r.url.endsWith('/console/stats'));
    expect(second.request.params.get('from')).toBe('2026-12-01');
    second.flush(answer);
    await tick();
    fixture.detectChanges();

    expect(text()).toContain('Smile Care');
  });
});
