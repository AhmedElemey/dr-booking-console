import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import ar from '../../../../public/i18n/ar.json';
import en from '../../../../public/i18n/en.json';
import { provideTestTranslations } from '../../../testing/test-providers';
import { ClinicCreateDialog } from './clinic-create-dialog';

/**
 * QA DEF-07 and DEF-09: the Clinics copy still described the old provisioning wizard (repositories, keys, branding),
 * and the New clinic dialog scrolled sideways at 1280px with its City helper line sitting on the next field's label.
 */
describe('the clinics copy', () => {
  const provisioning = /repositor|provision|مستودع|تجهيز/i;

  it.each([
    ['en', en],
    ['ar', ar],
  ])('%s no longer talks about repositories or provisioning', (locale, messages) => {
    const clinics = messages.clinics as Record<string, string>;
    for (const key of ['subtitle', 'createHint', 'slugHint']) {
      expect(provisioning.test(clinics[key]), `${locale} clinics.${key}: ${clinics[key]}`).toBe(
        false,
      );
    }
  });
});

describe('ClinicCreateDialog', () => {
  async function open() {
    TestBed.configureTestingModule({
      imports: [ClinicCreateDialog],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        ...provideTestTranslations('en'),
        { provide: MatDialogRef, useValue: { close: () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(ClinicCreateDialog);
    fixture.detectChanges();
    // The form asks the API which cities it may offer before it can be filled in.
    TestBed.inject(HttpTestingController)
      .expectOne((request) => request.url.includes('/console/places'))
      .flush({
        governorates: [
          {
            id: 'g1',
            code: 'cairo',
            nameAr: 'القاهرة',
            nameEn: 'Cairo',
            sortOrder: 1,
            isActive: true,
            cities: [
              { id: 'c1', governorateId: 'g1', nameAr: 'القاهرة', nameEn: 'Cairo', sortOrder: 1, isActive: true },
            ],
          },
          {
            id: 'g2',
            code: 'dakahlia',
            nameAr: 'الدقهلية',
            nameEn: 'Dakahlia',
            sortOrder: 2,
            isActive: true,
            cities: [
              { id: 'c2', governorateId: 'g2', nameAr: 'المنصورة', nameEn: 'Mansoura', sortOrder: 1, isActive: true },
            ],
          },
        ],
      });
    await fixture.whenStable();
    return fixture;
  }

  it('prints its explanation once, not twice in a row', async () => {
    const fixture = await open();
    const host = fixture.nativeElement as HTMLElement;
    const hint = en.clinics.createHint as string;
    const paragraphs = [...host.querySelectorAll('p')].filter((p) => p.textContent?.trim() === hint);
    expect(paragraphs.length).toBe(1);
  });

  it('asks for the clinic itself and nothing about repositories', async () => {
    const fixture = await open();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toMatch(/repositor|provision/i);
    // Six typed fields plus the governorate and city lists, which come from the platform's place list (item 13).
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('input').length).toBe(6);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('mat-select').length).toBe(2);
  });

  it('lets a helper line that wraps to two lines grow, instead of running into the field below', async () => {
    // At 1280px the dialog is 560px wide and its two 248px columns wrap the city and slug helper lines onto a second
    // line. The default fixed one-line subscript area is 20px, so the wrapped line drew over the next row. Dynamic
    // subscript sizing lets each field take the height its own helper text needs.
    const fixture = await open();
    const fields = [...(fixture.nativeElement as HTMLElement).querySelectorAll('mat-form-field')];
    expect(fields.length).toBe(8);
    for (const field of fields) {
      const wrapper = field.querySelector('.mat-mdc-form-field-subscript-wrapper');
      expect(wrapper?.classList.contains('mat-mdc-form-field-subscript-dynamic-size')).toBe(true);
    }
    // The city, governorate and slug fields are the ones that carry a helper line.
    const hinted = fields.filter((f) => f.querySelector('mat-hint'));
    expect(hinted.length).toBe(3);
  });

  // QA C-02 and item 13: the form promised "one of the platform's cities" and offered a free text field, so a city was
  // only refused after submit and a town typed two ways split what patients search. The place now comes from the
  // platform's own list, governorate first and then its cities, and both are required.
  it("offers the platform's governorates and their cities, and needs both", async () => {
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;

    // Two lists (governorate and city) and no free-text city field.
    expect(el.querySelectorAll('mat-select').length).toBe(2);
    expect(el.querySelectorAll('input[name="city"]').length).toBe(0);

    const dialog = fixture.componentInstance as unknown as {
      draft: {
        nameAr: string;
        nameEn: string;
        addressAr: string;
        addressEn: string;
        phone: string;
        governorateId: string;
        cityId: string;
      };
      cities(): { id: string }[];
      governorateChanged(): void;
      complete(): boolean;
    };
    // Everything typed but the place: Save stays off until both lists have a value.
    Object.assign(dialog.draft, {
      nameAr: 'عيادة',
      nameEn: 'Clinic',
      addressAr: 'شارع',
      addressEn: 'Street',
      phone: '0221234567',
    });
    expect(dialog.complete()).toBe(false);

    // A governorate offers its own cities, and picking another one drops a city that does not belong to it.
    dialog.draft.governorateId = 'g2';
    expect(dialog.cities().map((city) => city.id)).toEqual(['c2']);
    dialog.draft.cityId = 'c2';
    expect(dialog.complete()).toBe(true);
    dialog.draft.governorateId = 'g1';
    dialog.governorateChanged();
    expect(dialog.draft.cityId).toBe('');
  });

  it('is sized by the viewport, so it cannot scroll sideways at 1280px', () => {
    // The component's own styles are what the browser gets: a fixed minimum wider than the dialog was the defect.
    const styles = (
      ClinicCreateDialog as unknown as { ɵcmp: { styles: string[] } }
    ).ɵcmp.styles.join('\n');
    expect(styles).toContain('min(720px, 92vw)');
    expect(styles).not.toMatch(/min-inline-size:\s*min\(640px/);
    // The grid never demands a column wider than the space it is given.
    expect(styles).toContain('minmax(min(100%, 240px), 1fr)');
  });

  // Item 12: the mobile and the identifier are checked here, so a "123" phone or a "Smile Care" slug is refused before
  // the request, with the reason under the field, instead of travelling to the API and coming back as a toast.
  it('refuses a phone that is not an Egyptian number, and a slug the API would have to rewrite', async () => {
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;
    const dialog = fixture.componentInstance as unknown as {
      complete(): boolean;
      phoneError(): string | null;
      slugError(): string | null;
    };

    // The form is filled the way a supervisor fills it: through the fields, so the model and the controls agree.
    const type = async (name: string, value: string) => {
      const input = el.querySelector(`input[name="${name}"]`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const choose = (name: string, value: string) => {
      const select = fixture.debugElement.query(By.css(`mat-select[name="${name}"]`)).componentInstance as {
        value: string;
      };
      select.value = value;
      fixture.detectChanges();
    };

    await type('nameAr', 'عيادة');
    await type('nameEn', 'Clinic');
    await type('addressAr', 'شارع');
    await type('addressEn', 'Street');
    choose('governorateId', 'g1');
    choose('cityId', 'c1');
    await type('phone', '123');

    expect(dialog.phoneError()).toBe('errors.INVALID_CLINIC_PHONE');
    expect(dialog.complete()).toBe(false);
    expect(el.querySelector('.field-error')?.textContent).toContain('Enter a valid Egyptian phone number');

    // A landline is a clinic's line too, so it passes.
    await type('phone', '0221234567');
    expect(dialog.phoneError()).toBeNull();
    expect(dialog.complete()).toBe(true);

    await type('slug', 'Smile Care');
    expect(dialog.slugError()).toBe('validation.slug');
    expect(dialog.complete()).toBe(false);
    expect(el.querySelector('.field-error')?.textContent).toContain('Lowercase letters');

    // Empty is allowed: the server derives the slug from the name.
    await type('slug', '');
    expect(dialog.slugError()).toBeNull();
    expect(dialog.complete()).toBe(true);
  });

  it('sends the number the API stores, not the digits as typed', async () => {
    const fixture = await open();
    const el = fixture.nativeElement as HTMLElement;
    const dialog = fixture.componentInstance as unknown as { save(): Promise<void> };
    const http = TestBed.inject(HttpTestingController);

    const type = async (name: string, value: string) => {
      const input = el.querySelector(`input[name="${name}"]`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const choose = (name: string, value: string) => {
      const select = fixture.debugElement.query(By.css(`mat-select[name="${name}"]`)).componentInstance as {
        value: string;
      };
      select.value = value;
      fixture.detectChanges();
    };

    await type('nameAr', 'عيادة');
    await type('nameEn', 'Clinic');
    await type('addressAr', 'شارع');
    await type('addressEn', 'Street');
    choose('governorateId', 'g1');
    choose('cityId', 'c1');
    // Arabic-Indic digits and a dotted landline both pass the form's own check; the API would keep them as typed.
    await type('phone', '٠٢٢١٢٣٤٥٦٧');

    const saving = dialog.save();
    await Promise.resolve();
    const request = http.expectOne((r) => r.url.endsWith('/console/clinics') && r.method === 'POST');
    expect((request.request.body as { phone: string }).phone).toBe('+20221234567');
    request.flush({ id: 'clinic-new' });
    await saving;

    // The same for a number written with dots.
    await type('phone', '02.2123.4567');
    const second = dialog.save();
    await Promise.resolve();
    const next = http.expectOne((r) => r.url.endsWith('/console/clinics') && r.method === 'POST');
    expect((next.request.body as { phone: string }).phone).toBe('+20221234567');
    next.flush({ id: 'clinic-new' });
    await second;
  });
});


// QA: both dialog titles rendered with a space before the first letter, because the interpolation sat on its own line
// inside the heading.
describe('the dialog title', () => {
  it.each([
    ['New clinic', false],
    ['Edit clinic', true],
  ])('renders "%s" with no leading space', async (title, editing) => {
    TestBed.configureTestingModule({
      imports: [ClinicCreateDialog],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        ...provideTestTranslations('en'),
        ...(editing
          ? [
              {
                provide: MAT_DIALOG_DATA,
                useValue: {
                  clinic: {
                    id: 'c1',
                    nameAr: 'عيادة',
                    nameEn: 'Clinic',
                    slug: 'clinic',
                    region: 'Cairo',
                    addressAr: 'شارع',
                    addressEn: 'Street',
                    city: 'Cairo',
                    latitude: 30.0,
                    longitude: 31.2,
                    phone: '0221234567',
                    timezone: 'Africa/Cairo',
                    isActive: true,
                    showPrices: true,
                    logoUrl: null,
                    coverImageUrl: null,
                  },
                },
              },
            ]
          : []),
        { provide: MatDialogRef, useValue: { close: () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(ClinicCreateDialog);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne((request) => request.url.includes('/console/places'))
      .flush({
        governorates: [
          {
            id: 'g1',
            code: 'cairo',
            nameAr: 'القاهرة',
            nameEn: 'Cairo',
            sortOrder: 1,
            isActive: true,
            cities: [
              { id: 'c1', governorateId: 'g1', nameAr: 'القاهرة', nameEn: 'Cairo', sortOrder: 1, isActive: true },
            ],
          },
          {
            id: 'g2',
            code: 'dakahlia',
            nameAr: 'الدقهلية',
            nameEn: 'Dakahlia',
            sortOrder: 2,
            isActive: true,
            cities: [
              { id: 'c2', governorateId: 'g2', nameAr: 'المنصورة', nameEn: 'Mansoura', sortOrder: 1, isActive: true },
            ],
          },
        ],
      });
    await fixture.whenStable();

    const heading = (fixture.nativeElement as HTMLElement).querySelector('h2[mat-dialog-title]')!;
    expect(heading.textContent).toBe(title);
  });

});
