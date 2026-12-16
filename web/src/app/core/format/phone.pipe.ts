import { Pipe, PipeTransform } from '@angular/core';

import { formatEgyptPhone } from './phone';

/**
 * A phone number grouped the way the rest of the product shows one (`+20 101 234 5678`). Pair it with `<bdi>` or
 * `dir="ltr"` so the number keeps its own direction on an Arabic page.
 */
@Pipe({ name: 'phone' })
export class PhonePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatEgyptPhone(value);
  }
}
