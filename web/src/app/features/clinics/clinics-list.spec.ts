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
