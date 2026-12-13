import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ToastService } from '../../core/http/toast.service';
import { ClinicsList } from './clinics-list';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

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
    await tick();
    const request = http.expectOne((r) => r.url.includes('/console/clinics'));
    expect(request.request.params.get('q')).toBe('smile');
    expect(request.request.params.get('page')).toBe('1');
    request.flush({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    await tick();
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
