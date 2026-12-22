import { formatDate } from '@angular/common';
import { Pipe, PipeTransform, inject } from '@angular/core';

import { LanguageService } from './language.service';

/**
 * The console's dates follow the console's language. In Arabic the date reads day-first with the
 * Arabic separator and the Arabic AM/PM marker ("15‏/12‏/2026، 7:30 م"); in English it stays
 * Material's short form. Digits stay Western in both, as everywhere else in the console.
 *
 * Impure on purpose: the language is a signal, and a pure pipe would keep the previous language's
 * text on screen until the value itself changed.
 */
@Pipe({ name: 'consoleDate', pure: false })
export class ConsoleDatePipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(value: Date | string | number | null | undefined, format = 'short'): string {
    return consoleDate(value, format, this.language.language());
  }
}

/**
 * The same date, for a line that is built in code instead of the template (the week a report covers is read inside a
 * translated sentence). Both paths use this one function, so a date never reads two ways on the same screen.
 */
export function consoleDate(
  value: Date | string | number | null | undefined,
  format = 'short',
  language: 'ar' | 'en' = 'en',
): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  return formatDate(value, format, language === 'ar' ? 'ar' : 'en-US');
}
