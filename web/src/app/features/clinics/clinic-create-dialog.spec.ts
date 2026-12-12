import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';

import ar from '../../../../public/i18n/ar.json';
import en from '../../../../public/i18n/en.json';
import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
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
      expect(provisioning.test(clinics[key]), `${locale} clinics.${key}: ${clinics[key]}`).toBe(false);
    }
  });
});

describe('ClinicCreateDialog', () => {
  async function open() {
    TestBed.configureTestingModule({
      imports: [ClinicCreateDialog],
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        { provide: MatDialogRef, useValue: { close: () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(ClinicCreateDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  it('asks for the clinic itself and nothing about repositories', async () => {
    const fixture = await open();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toMatch(/repositor|provision/i);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('input').length).toBe(8);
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
});
