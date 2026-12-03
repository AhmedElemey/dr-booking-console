import { Component, inject, signal } from '@angular/core';
import { FormBuilder, FormControl, FormGroupDirective, NgForm, ReactiveFormsModule, Validators } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslatePipe } from '@ngx-translate/core';

import { ConsoleApi } from '../../core/api/console.api';
import { AuthService } from '../../core/auth/auth.service';
import { errorCode, errorMessageKey } from '../../core/http/error-codes';

/** Lets the signed-in super admin rotate their own password, so SuperAdmin__Password is not the only way. */
@Component({
  selector: 'app-change-password',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'password.title' | translate }}</h1>
        <p class="muted">{{ 'password.subtitle' | translate }}</p>
      </div>
    </div>

    <form class="card change-password" [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-form-field appearance="outline">
        <mat-label>{{ 'password.current' | translate }}</mat-label>
        <input
          matInput
          type="password"
          formControlName="currentPassword"
          dir="ltr"
          autocomplete="current-password"
          [errorStateMatcher]="matcher"
        />
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>{{ 'password.new' | translate }}</mat-label>
        <input
          matInput
          type="password"
          formControlName="newPassword"
          dir="ltr"
          autocomplete="new-password"
          [errorStateMatcher]="matcher"
        />
        <mat-hint>{{ 'password.hint' | translate }}</mat-hint>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>{{ 'password.confirm' | translate }}</mat-label>
        <input
          matInput
          type="password"
          formControlName="confirmPassword"
          dir="ltr"
          autocomplete="new-password"
          [errorStateMatcher]="matcher"
        />
      </mat-form-field>

      @if (error()) {
        <p class="form-error" role="alert">{{ error() | translate }}</p>
      }
      @if (done()) {
        <p class="form-ok" role="status">
          <mat-icon>check_circle</mat-icon>{{ 'password.changed' | translate }}
        </p>
      }

      <button mat-flat-button type="submit" [disabled]="busy()">
        @if (busy()) {
          <mat-spinner diameter="20" />
        } @else {
          {{ 'password.submit' | translate }}
        }
      </button>
    </form>
  `,
  styles: [
    `
      .change-password {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 4px;
        inline-size: min(520px, 100%);
      }
      .change-password mat-form-field {
        margin-block-end: 12px;
      }
      .change-password button[type='submit'] {
        align-self: flex-start;
        margin-block-start: 8px;
      }
      .form-ok {
        display: flex;
        align-items: center;
        gap: 6px;
        color: var(--c-ok, #15803d);
        font-size: 13px;
        margin: 4px 0;
      }
      .form-ok mat-icon {
        font-size: 18px;
        block-size: 18px;
        inline-size: 18px;
      }
    `,
  ],
})
export class ChangePassword {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ConsoleApi);
  private readonly auth = inject(AuthService);

  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal<string | null>(null);

  /** After a successful change the form is cleared on purpose, so it must not paint "required" errors. */
  protected readonly matcher = new SuccessSafeErrorMatcher(this.done);

  /** Mirrors AuthService.MinimumPasswordLength and MaximumPasswordLength on the API. */
  protected readonly minimumLength = 12;
  protected readonly maximumLength = 128;

  protected readonly form = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required, Validators.maxLength(this.maximumLength)]],
    newPassword: [
      '',
      [Validators.required, Validators.minLength(this.minimumLength), Validators.maxLength(this.maximumLength)],
    ],
    confirmPassword: ['', [Validators.required, Validators.maxLength(this.maximumLength)]],
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    this.done.set(false);
    if (this.form.invalid) {
      this.error.set('errors.VALIDATION_FAILED');
      return;
    }

    const { currentPassword, newPassword, confirmPassword } = this.form.getRawValue();
    if (newPassword !== confirmPassword) {
      this.error.set('password.mismatch');
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    this.api.changePassword(currentPassword, newPassword).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.done.set(true);
        // The change ends the token this request was made with, so keep the session on the fresh one.
        this.auth.adoptToken(res.accessToken);
        // Clear the fields so no password stays on screen, and mark them untouched so clearing does not
        // paint a "required" error under the success message.
        this.form.reset();
        this.form.markAsUntouched();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.error.set(errorMessageKey(errorCode(e)));
      },
    });
  }
}

/** Hides field errors once the change succeeded: the cleared form is empty, not wrong. */
class SuccessSafeErrorMatcher implements ErrorStateMatcher {
  constructor(private readonly done: () => boolean) {}

  isErrorState(control: FormControl | null, form: FormGroupDirective | NgForm | null): boolean {
    if (this.done()) return false;
    const submitted = !!form && form.submitted;
    return !!(control && control.invalid && (control.dirty || control.touched || submitted));
  }
}
