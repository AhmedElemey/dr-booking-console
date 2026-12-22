import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ToastService } from '../../core/http/toast.service';
import { PlacesPage } from './places-page';

const places = {
  governorates: [
    {
      id: 'g1',
      code: 'dakahlia',
      nameAr: 'الدقهلية',
      nameEn: 'Dakahlia',
      sortOrder: 1,
      isActive: true,
      cities: [
        { id: 'c1', governorateId: 'g1', nameAr: 'المنصورة', nameEn: 'Mansoura', sortOrder: 1, isActive: true },
      ],
    },
  ],
};

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Item 13: the console's place screen, where a governorate or a city is added and corrected. */
describe('PlacesPage', () => {
  let http: HttpTestingController;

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
  });

  it('lists the platform places the API returns', async () => {
    const fixture = TestBed.createComponent(PlacesPage);
    fixture.detectChanges();
    http.expectOne((request) => request.url.includes('/console/places')).flush(places);
    await tick();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Dakahlia');
    expect(text).toContain('Mansoura');
  });

  it('adds a city inside the governorate it was started from', async () => {
    const fixture = TestBed.createComponent(PlacesPage);
    fixture.detectChanges();
    http.expectOne((request) => request.url.includes('/console/places')).flush(places);
    await tick();

    const page = fixture.componentInstance as unknown as {
      startCity(governorate: unknown): void;
      cityForm(): { nameAr: string; nameEn: string; governorateId: string } | null;
      saveCity(): Promise<void>;
    };
    page.startCity(places.governorates[0]);
    const form = page.cityForm()!;
    form.nameAr = 'طلخا';
    form.nameEn = 'Talkha';

    const saving = page.saveCity();
    await tick();
    const post = http.expectOne(
      (request) => request.url.endsWith('/console/places/cities') && request.method === 'POST',
    );
    expect(post.request.body.governorateId).toBe('g1');
    expect(post.request.body.nameEn).toBe('Talkha');
    post.flush({ ...places.governorates[0].cities[0], id: 'c2', nameAr: 'طلخا', nameEn: 'Talkha' });
    // The page reloads the list once the city is saved, so that answer comes before the save settles.
    await tick();
    http.expectOne((request) => request.url.includes('/console/places')).flush(places);
    await saving;
  });

  // Item 10: the two edit buttons printed the translation key itself ("common.edit") because the key was missing from
  // both files, so the supervisor read the key instead of a word.
  it('labels the governorate and city edit buttons with a word, not the key', async () => {
    const fixture = TestBed.createComponent(PlacesPage);
    fixture.detectChanges();
    http.expectOne((request) => request.url.includes('/console/places')).flush(places);
    await tick();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('common.edit');
    const labels = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].map((b) =>
      (b.textContent ?? '').trim(),
    );
    // The icon's ligature is part of the button's text, so the label is matched inside it.
    expect(labels.some((label) => label.includes('Edit'))).toBe(true);
  });
});
