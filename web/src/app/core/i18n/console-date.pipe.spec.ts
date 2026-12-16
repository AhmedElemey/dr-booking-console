import { registerLocaleData } from '@angular/common';
import localeAr from '@angular/common/locales/ar';
import { TestBed } from '@angular/core/testing';

import { provideTestTranslations } from '../../../testing/test-providers';
import { ConsoleDatePipe } from './console-date.pipe';
import { LanguageService } from './language.service';

registerLocaleData(localeAr);

const at = new Date(2026, 11, 15, 19, 30);

function pipe(lang: 'ar' | 'en'): ConsoleDatePipe {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [...provideTestTranslations(lang)] });
  TestBed.inject(LanguageService).use(lang);
  return TestBed.runInInjectionContext(() => new ConsoleDatePipe());
}

describe('ConsoleDatePipe', () => {
  it('reads day-first in Arabic, with the Arabic separator and AM/PM marker', () => {
    expect(pipe('ar').transform(at)).toBe('15‏/12‏/2026، 7:30 م');
  });

  it('keeps the English short form in English', () => {
    expect(pipe('en').transform(at)).toBe('12/15/26, 7:30\u202fPM');
  });

  it('formats the moment it is given, not the machine zone', () => {
    // The audit trail hands over the instant the API reported; the pipe must not shift it.
    expect(pipe('en').transform(new Date(2026, 0, 2, 9, 5))).toBe('1/2/26, 9:05\u202fAM');
  });

  it('renders nothing for an empty value', () => {
    expect(pipe('ar').transform(null)).toBe('');
    expect(pipe('ar').transform(undefined)).toBe('');
  });
});
