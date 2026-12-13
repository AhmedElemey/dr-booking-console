import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ToastService } from '../../core/http/toast.service';
import { ClinicsList } from './clinics-list';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
/** The search box waits 300ms after the last key; this is long enough for it to have asked. */
const afterDebounce = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 350));

describe('ClinicsList filters', () => {
  let fixture: ComponentFixture<ClinicsList>;
  let http: HttpTestingController;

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
      .expectOne((r) => r.url.includes('/console/clinics'))
      .flush({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    fixture.detectChanges();
    await tick();
  });

  function list(): {
    searchChanged(term: string): void;
    stateChanged(state: 'all' | 'active' | 'suspended'): void;
  } {
    return fixture.componentInstance as unknown as {
      searchChanged(term: string): void;
      stateChanged(state: 'all' | 'active' | 'suspended'): void;
    };
  }

  it('sends the search term, and goes back to the first page', async () => {
    list().searchChanged('smile');
    await afterDebounce();
    const request = http.expectOne((r) => r.url.includes('/console/clinics'));
    expect(request.request.params.get('q')).toBe('smile');
    expect(request.request.params.get('page')).toBe('1');
    request.flush({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    await tick();
  });

  it('asks once for a typed word, not once per key', async () => {
    for (const term of ['s', 'sm', 'smi', 'smil', 'smile']) list().searchChanged(term);
    await afterDebounce();
    const requests = http.match((r) => r.url.includes('/console/clinics'));
    expect(requests.length).toBe(1);
    expect(requests[0].request.params.get('q')).toBe('smile');
    requests[0].flush({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    await tick();
  });

  it('a slow answer to an older search does not replace a newer one', async () => {
    const slow = (name: string) => ({
      id: name,
      nameAr: name,
      nameEn: name,
      slug: name,
      region: 'Cairo',
      addressAr: 'a',
      addressEn: 'a',
      city: 'Cairo',
      latitude: null,
      longitude: null,
      phone: '0221234567',
      timezone: 'Africa/Cairo',
      isActive: true,
      showPrices: true,
      logoUrl: null,
      coverImageUrl: null,
    });

    list().searchChanged('sm');
    await afterDebounce();
    const first = http.expectOne((r) => r.url.includes('/console/clinics') && r.params.get('q') === 'sm');

    list().searchChanged('smile');
    await afterDebounce();
    const second = http.expectOne((r) => r.url.includes('/console/clinics') && r.params.get('q') === 'smile');

    // The newer answer arrives first, then the older one comes back late.
    second.flush({ items: [slow('smile')], totalCount: 1, page: 1, pageSize: 20 });
    await tick();
    first.flush({ items: [slow('sm')], totalCount: 1, page: 1, pageSize: 20 });
    await tick();

    const clinics = (fixture.componentInstance as unknown as { clinics: () => { id: string }[] }).clinics();
    expect(clinics.map((c) => c.id)).toEqual(['smile']);
  });

  it('sends the state the supervisor picked', async () => {
    list().stateChanged('suspended');
    await tick();
    const request = http.expectOne((r) => r.url.includes('/console/clinics'));
    expect(request.request.params.get('isActive')).toBe('false');
    request.flush({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    await tick();
  });

  it('asks for every clinic again when the filters are cleared', async () => {
    list().stateChanged('active');
    await tick();
    http.expectOne((r) => r.url.includes('/console/clinics')).flush({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    await tick();
    list().stateChanged('all');
    await tick();
    const request = http.expectOne((r) => r.url.includes('/console/clinics'));
    expect(request.request.params.has('isActive')).toBe(false);
    request.flush({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    await tick();
  });
});
