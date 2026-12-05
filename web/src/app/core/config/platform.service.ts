import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ConsoleApi } from '../api/console.api';

/** The platform display name (one server setting, `Platform__Name`) used everywhere in the UI. */
@Injectable({ providedIn: 'root' })
export class PlatformService {
  private readonly api = inject(ConsoleApi);
  private readonly document = inject(DOCUMENT);

  readonly name = signal('Dr booking');

  async load(): Promise<void> {
    try {
      const platform = await firstValueFrom(this.api.platform());
      this.name.set(platform.name);
    } catch {
      // Unreachable API: keep the default name; the login page will show the real problem.
    }
    this.document.title = this.name();
  }
}
