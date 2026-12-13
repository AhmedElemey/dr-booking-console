import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ToastService } from '../../core/http/toast.service';
import { ClinicsList } from './clinics-list';

const clinic = {
  id: 'clinic-1',
  nameAr: 'عيادة تجريبية',
  nameEn: 'Test clinic bakly',
  slug: 'test-clinic-bakly',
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

describe('ClinicsList card layout', () => {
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
      .expectOne((request) => request.url.includes('/console/clinics'))
      .flush({ items: [clinic], totalCount: 1, page: 1, pageSize: 20 });
    fixture.detectChanges();
    await tick();
  });

  // QA C-04 and C-05: the shared card laid the name, the city line and the chip out as three columns, so at 390px
  // the name and the city line were squeezed into ~90px and broke word by word, and in Arabic the name sat on top of
  // the city line. The list card stacks its own rows and wraps inside the width it is given.
  it('stacks the name, the city line and the actions instead of squeezing them into columns', () => {
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const card = el.querySelector('.clinic-card');
    expect(card?.classList.contains('tile')).toBe(true);

    // The name and the city line are separate rows of the card, never the same box.
    const heading = card?.querySelector('h2');
    const meta = card?.querySelector('p.muted');
    expect(heading?.textContent?.trim()).toBe('Test clinic bakly');
    expect(meta?.parentElement).toBe(card);
    expect(meta?.textContent).toContain('Cairo · Cairo · test-clinic-bakly');

    const css = (ClinicsList as unknown as { ɵcmp: { styles: string[] } }).ɵcmp.styles.join('\n');
    // The name column takes what is left, and both texts wrap inside it rather than forcing the card wider.
    expect(css).toContain('grid-template-columns: minmax(0, 1fr) auto');
    expect(css).toContain('overflow-wrap: anywhere');
    // One card per row on a phone, so a card is as wide as the screen.
    expect(css).toContain('@media (max-width: 600px)');
  });
});
