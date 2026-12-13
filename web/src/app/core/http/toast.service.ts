import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';

import { errorText } from './error-codes';

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly snackBar = inject(MatSnackBar);
  private readonly translate = inject(TranslateService);

  success(key: string, params?: object): void {
    this.open(this.translate.instant(key, params), 'toast-success');
  }

  /** Shows what the API said about a failure: its field message or detail, else the text for its code. */
  error(error: unknown): void {
    const text = errorText(error);
    this.open('key' in text ? this.translate.instant(text.key) : text.text, 'toast-error');
  }

  private open(message: string, panelClass: string): void {
    this.snackBar.open(message, this.translate.instant('common.close'), {
      duration: 5000,
      panelClass,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
    });
  }
}
