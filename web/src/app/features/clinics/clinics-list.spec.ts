import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PageEvent } from '@angular/material/paginator';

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

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('ClinicsList', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<ClinicsList>;

  beforeEach(async () => {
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
      .flush({ items: [clinic], totalCount: 120, page: 1, pageSize: 20 });
    fixture.detectChanges();
    await tick();
  });

  // QA C-16: the pager was there but paging itself was never proven, because the test platform has no clinic past the
  // first page. Sixty clinics over three pages, each page asking for its own number and drawing its own rows.
  it('pages through more than fifty clinics, a page at a time', async () => {
    const page = (from: number) =>
      Array.from({ length: 20 }, (_, i) => ({
        ...clinic,
        id: `c${from + i}`,
        slug: `c${from + i}`,
      }));
    const list = fixture.componentInstance as unknown as { turn(event: PageEvent): void };
    const cards = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('.clinic-card')].map(
        (c) => c.textContent,
      );

    // Page one is the twenty the first request answered with.
    await tick();
    fixture.detectChanges();
    expect(cards()).toHaveLength(1);

    list.turn({ pageIndex: 1, pageSize: 20, length: 60 } as PageEvent);
    const second = http.expectOne((request) => request.url.includes('/console/clinics'));
    expect(second.request.params.get('page')).toBe('2');
    expect(second.request.params.get('pageSize')).toBe('20');
    second.flush({ items: page(21), totalCount: 60, page: 2, pageSize: 20 });
    await tick();
    fixture.detectChanges();
    expect(cards()).toHaveLength(20);
    expect(cards()[0]).toContain('c21');

    list.turn({ pageIndex: 2, pageSize: 20, length: 60 } as PageEvent);
    const third = http.expectOne((request) => request.url.includes('/console/clinics'));
    expect(third.request.params.get('page')).toBe('3');
    third.flush({ items: page(41), totalCount: 60, page: 3, pageSize: 20 });
    await tick();
    fixture.detectChanges();
    expect(cards()).toHaveLength(20);
    expect(cards()[19]).toContain('c60');

    const pager = (fixture.nativeElement as HTMLElement).querySelector('mat-paginator');
    expect(pager).toBeTruthy();
    expect((fixture.componentInstance as unknown as { total(): number }).total()).toBe(60);
  });

  // QA: the empty list told a supervisor to "create the first one" even when clinics existed and only the search had
  // found nothing.
  it('tells an empty search apart from an empty platform', async () => {
    const el = fixture.nativeElement as HTMLElement;
    const list = fixture.componentInstance as unknown as {
      turn(event: PageEvent): void;
      searchChanged(term: string): void;
      narrowed(): boolean;
    };
    const emptyText = () => el.querySelector('.empty p')?.textContent?.trim();

    // A search that matches nothing says so, and does not offer to create the first clinic.
    list.searchChanged('nothing-matches-this');
    await new Promise((resolve) => setTimeout(resolve, 350));
    http
      .expectOne((request) => request.url.includes('/console/clinics'))
      .flush({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    await tick();
    fixture.detectChanges();
    expect(list.narrowed()).toBe(true);
    expect(emptyText()).toBe('No clinics match this search.');

    // Cleared back to the whole platform with nothing in it, the hint to create the first one comes back.
    list.searchChanged('');
    await new Promise((resolve) => setTimeout(resolve, 350));
    http
      .expectOne((request) => request.url.includes('/console/clinics'))
      .flush({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    await tick();
    fixture.detectChanges();
    expect(list.narrowed()).toBe(false);
    expect(emptyText()).toBe(
      'No clinics on the platform yet. Create the first one with “New clinic”.',
    );
  });

  // QA C-06: the paginator offered 50 and 100 while the request kept asking for 20, so a supervisor who picked 100
  // was shown 20 rows and a page count that was not the truth.
  it('asks for the number of rows the supervisor picked', async () => {
    const list = fixture.componentInstance as unknown as { turn(event: PageEvent): void };

    list.turn({ pageIndex: 0, pageSize: 50, length: 120 } as PageEvent);
    const second = http.expectOne((request) => request.url.includes('/console/clinics'));
    expect(second.request.params.get('pageSize')).toBe('50');
    expect(second.request.params.get('page')).toBe('1');
    second.flush({ items: [], totalCount: 120, page: 1, pageSize: 50 });
    await tick();

    // The next page keeps the size the supervisor picked instead of falling back to twenty.
    list.turn({ pageIndex: 1, pageSize: 50, length: 120 } as PageEvent);
    const third = http.expectOne((request) => request.url.includes('/console/clinics'));
    expect(third.request.params.get('pageSize')).toBe('50');
    expect(third.request.params.get('page')).toBe('2');
    third.flush({ items: [], totalCount: 120, page: 2, pageSize: 50 });
    await tick();
  });
});
