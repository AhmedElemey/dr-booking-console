import { Component, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { ConsoleApi } from '../../core/api/console.api';
import { PlatformAdmin } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { errorCode } from '../../core/http/error-codes';
import { ToastService } from '../../core/http/toast.service';
import { ConfirmData, ConfirmDialog } from '../../shared/confirm-dialog';

/** Which change is waiting for the password and a live code. */
type Pending = 'recovery' | 'reset';

/**
 * The signed-in admin's own security: the account, its authenticator, its recovery codes and its password.
 *
 * Two limits are stated on the page instead of being papered over. An account holds one authenticator, so this replaces
 * it rather than adding a second device; and the replacement ends this session, because a console session needs an
 * enrolled authenticator, so the admin signs in again and meets the enrolment step.
 */
@Component({
  selector: 'app-security-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    TranslatePipe,
  ],
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'security.title' | translate }}</h1>
        <p class="muted">{{ 'security.subtitle' | translate }}</p>
      </div>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (unsupported()) {
      <section class="clinic-card stack">
        <p class="muted">{{ 'security.unsupported' | translate }}</p>
      </section>
    }

    @if (account(); as account) {
      <section class="clinic-card stack">
        <h2>{{ 'security.account' | translate }}</h2>
        <div class="security-facts">
          <div>
            <small class="muted">{{ 'security.email' | translate }}</small>
            <strong dir="ltr">{{ account.email }}</strong>
          </div>
          <div>
            <small class="muted">{{ 'security.phone' | translate }}</small>
            <strong dir="ltr">{{ account.phone }}</strong>
          </div>
          <div>
            <small class="muted">{{ 'security.authenticator' | translate }}</small>
            @if (account.authenticatorEnabledAt) {
              <strong>{{ 'security.enrolled' | translate }}</strong>
            } @else {
              <strong class="muted">{{ 'security.notEnrolled' | translate }}</strong>
            }
          </div>
          <div>
            <small class="muted">{{ 'security.recoveryCodes' | translate }}</small>
            <strong>{{ account.recoveryCodesLeft }}</strong>
          </div>
        </div>
      </section>

      <section class="clinic-card stack">
        <h2>{{ 'security.authenticator' | translate }}</h2>
        <p class="muted">{{ 'security.authenticatorHint' | translate }}</p>
        <p class="muted">{{ 'security.oneDevice' | translate }}</p>
        <div class="actions">
          <button mat-button type="button" (click)="start('recovery')">
            {{ 'security.regenerate' | translate }}
          </button>
          <button mat-button type="button" (click)="startReset()">
            {{ 'security.reset' | translate }}
          </button>
        </div>

        @if (pending()) {
          <form class="secret-form" (ngSubmit)="submitSecret()" novalidate>
            <p class="form-error" role="alert">
              {{
                (pending() === 'reset' ? 'security.resetWarning' : 'security.regenerateWarning')
                  | translate
              }}
            </p>
            <mat-form-field appearance="outline">
              <mat-label>{{ 'security.currentPassword' | translate }}</mat-label>
              <input
                matInput
                type="password"
                dir="ltr"
                [(ngModel)]="secret.currentPassword"
                name="currentPassword"
                autocomplete="current-password"
              />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>{{ 'security.code' | translate }}</mat-label>
              <input
                matInput
                type="text"
                dir="ltr"
                inputmode="numeric"
                [(ngModel)]="secret.code"
                name="code"
                autocomplete="one-time-code"
              />
              <mat-hint>{{ 'security.codeHint' | translate }}</mat-hint>
            </mat-form-field>
            <div class="actions">
              <button mat-button type="button" (click)="cancel()">
                {{ 'common.cancel' | translate }}
              </button>
              <button mat-flat-button type="submit" [disabled]="busy() || !secretComplete()">
                {{ 'common.save' | translate }}
              </button>
            </div>
          </form>
        }

        @if (codes().length > 0) {
          <div class="codes">
            <p class="form-error">{{ 'security.codesOnce' | translate }}</p>
            <ul class="recovery-codes">
              @for (code of codes(); track code) {
                <li dir="ltr">{{ code }}</li>
              }
            </ul>
            <button mat-button type="button" (click)="codes.set([])">
              {{ 'security.codesSaved' | translate }}
            </button>
          </div>
        }
      </section>

      <section class="clinic-card stack">
        <h2>{{ 'security.password' | translate }}</h2>
        <p class="muted">{{ 'security.passwordHint' | translate }}</p>
        <form class="secret-form" (ngSubmit)="changePassword()" novalidate>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'security.currentPassword' | translate }}</mat-label>
            <input
              matInput
              type="password"
              dir="ltr"
              [(ngModel)]="password.current"
              name="current"
              autocomplete="current-password"
              required
              #currentCtrl="ngModel"
            />
            @if (currentCtrl.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            }
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'security.code' | translate }}</mat-label>
            <input
              matInput
              type="text"
              dir="ltr"
              inputmode="numeric"
              [(ngModel)]="password.code"
              name="passwordCode"
              autocomplete="one-time-code"
              required
              #codeCtrl="ngModel"
            />
            @if (codeCtrl.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            }
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'security.newPassword' | translate }}</mat-label>
            <input
              matInput
              type="password"
              dir="ltr"
              [(ngModel)]="password.next"
              name="next"
              autocomplete="new-password"
              required
              minlength="12"
              #nextCtrl="ngModel"
            />
            @if (nextCtrl.hasError('minlength') || nextCtrl.hasError('required')) {
              <mat-error>{{ 'validation.passwordLength' | translate }}</mat-error>
            }
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'security.confirmPassword' | translate }}</mat-label>
            <input
              matInput
              type="password"
              dir="ltr"
              [(ngModel)]="password.confirm"
              name="confirm"
              autocomplete="new-password"
              required
              #confirmCtrl="ngModel"
              [errorStateMatcher]="mismatchMatcher"
            />
            @if (mismatch()) {
              <mat-error>{{ 'security.mismatch' | translate }}</mat-error>
            } @else if (confirmCtrl.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            }
          </mat-form-field>
          <button mat-flat-button type="submit" [disabled]="busy() || !passwordComplete()">
            {{ 'security.changePassword' | translate }}
          </button>
        </form>
      </section>
    }
  `,
  styles: `
    .security-facts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
    }
    .security-facts div {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .secret-form {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: flex-start;
    }
    .secret-form .form-error {
      flex-basis: 100%;
    }
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .recovery-codes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 16px;
      font-family: monospace;
      padding-inline-start: 20px;
    }
  `,
})
export class SecurityPage {
  private readonly api = inject(ConsoleApi);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly auth = inject(AuthService);

  protected readonly account = signal<PlatformAdmin | null>(null);
  protected readonly loading = signal(true);
  protected readonly unsupported = signal(false);
  protected readonly busy = signal(false);
  protected readonly pending = signal<Pending | null>(null);
  protected readonly codes = signal<string[]>([]);

  protected secret = { currentPassword: '', code: '' };
  protected password = { current: '', code: '', next: '', confirm: '' };

  protected readonly mismatch = computed(
    () => this.password.confirm.length > 0 && this.password.next !== this.password.confirm,
  );

  /** QA N-07: the mismatch used to be a hint under a field that still looked valid; it is an error now. */
  protected readonly mismatchMatcher: ErrorStateMatcher = {
    isErrorState: (control: AbstractControl | null) =>
      this.mismatch() || !!(control && control.invalid && (control.dirty || control.touched)),
  };

  constructor() {
    void this.load();
  }

  protected secretComplete(): boolean {
    return this.secret.currentPassword.length > 0 && this.secret.code.trim().length > 0;
  }

  protected passwordComplete(): boolean {
    const form = this.password;
    return (
      form.current.length > 0 &&
      form.code.trim().length > 0 &&
      form.next.length >= 12 &&
      form.next === form.confirm
    );
  }

  protected start(action: Pending): void {
    this.codes.set([]);
    this.secret = { currentPassword: '', code: '' };
    this.pending.set(action);
  }

  /** Replacing the authenticator signs this session out, so it asks first. */
  protected async startReset(): Promise<void> {
    const data: ConfirmData = {
      titleKey: 'security.resetTitle',
      messageKey: 'security.resetMessage',
      confirmKey: 'security.reset',
    };
    const confirmed = await firstValueFrom(
      this.dialog.open<ConfirmDialog, ConfirmData, boolean>(ConfirmDialog, { data }).afterClosed(),
    );
    if (confirmed) this.start('reset');
  }

  protected cancel(): void {
    this.pending.set(null);
    this.secret = { currentPassword: '', code: '' };
  }

  protected async submitSecret(): Promise<void> {
    const action = this.pending();
    if (!action || this.busy() || !this.secretComplete()) return;
    this.busy.set(true);
    try {
      if (action === 'recovery') {
        const replaced = await firstValueFrom(
          this.api.regenerateRecoveryCodes({
            currentPassword: this.secret.currentPassword,
            totpCode: this.secret.code.trim(),
          }),
        );
        this.codes.set(replaced.recoveryCodes);
        this.toast.success('security.codesReplaced');
        await this.refresh();
      } else {
        await firstValueFrom(
          this.api.resetAuthenticator({
            currentPassword: this.secret.currentPassword,
            totpCode: this.secret.code.trim(),
          }),
        );
        // The session that asked for this is dead: a console session needs an enrolled authenticator.
        this.toast.success('security.resetDone');
        this.auth.logout();
        return;
      }
      this.pending.set(null);
      this.secret = { currentPassword: '', code: '' };
    } catch (error) {
      this.toast.error(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async changePassword(): Promise<void> {
    if (this.busy() || !this.passwordComplete()) return;
    this.busy.set(true);
    try {
      await firstValueFrom(
        this.api.changePassword({
          currentPassword: this.password.current,
          totpCode: this.password.code.trim(),
          newPassword: this.password.next,
        }),
      );
      this.toast.success('security.passwordChanged');
      this.password = { current: '', code: '', next: '', confirm: '' };
    } catch (error) {
      this.toast.error(error);
    } finally {
      this.busy.set(false);
    }
  }

  private async refresh(): Promise<void> {
    try {
      this.account.set(await firstValueFrom(this.api.security()));
    } catch {
      // The page keeps what it has; the toast already named the failure that mattered.
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.account.set(await firstValueFrom(this.api.security()));
    } catch (error) {
      if (errorCode(error) === 'NOT_FOUND') {
        this.unsupported.set(true);
      } else {
        this.toast.error(error);
      }
    } finally {
      this.loading.set(false);
    }
  }
}
