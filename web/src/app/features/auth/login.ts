import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { ConsoleEnrolment } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { PlatformService } from '../../core/config/platform.service';
import { errorCode } from '../../core/http/error-codes';
import { LanguageService } from '../../core/i18n/language.service';

type Step = 'credentials' | 'enrol' | 'verify';

/**
 * The way into the console: the admin's email and password, then a code from the authenticator. On a first sign-in the
 * authenticator is set up first, with the QR and the recovery codes shown once.
 */
@Component({
  selector: 'app-login',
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
    <div class="login-page">
      <div class="login-lang">
        <button mat-button type="button" (click)="languages.toggle()">
          <mat-icon>translate</mat-icon>
          {{ languages.language() === 'ar' ? 'English' : 'العربية' }}
        </button>
      </div>

      @if (step() === 'credentials') {
        <form class="login-card" [formGroup]="form" (ngSubmit)="submitCredentials()" novalidate>
          <h1 class="login-lockup">
            <img class="shell-lockup large" [src]="lockup()" [alt]="platform.name()" />
          </h1>
          <p class="muted login-subtitle">
            {{ 'login.subtitleBefore' | translate
            }}<span class="product-name">{{ platform.name() }}</span
            >{{ 'login.subtitleAfter' | translate }}
          </p>

          <mat-form-field appearance="outline">
            <mat-label>{{ 'login.email' | translate }}</mat-label>
            <input matInput type="email" dir="ltr" formControlName="email" autocomplete="username" />
            @if (form.controls.email.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            } @else if (form.controls.email.hasError('email')) {
              <mat-error>{{ 'validation.email' | translate }}</mat-error>
            }
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'login.password' | translate }}</mat-label>
            <input
              matInput
              type="password"
              dir="ltr"
              formControlName="password"
              autocomplete="current-password"
            />
            @if (form.controls.password.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            }
          </mat-form-field>

          @if (error()) {
            <p class="form-error" role="alert">{{ error() | translate }}</p>
          }
          <button mat-flat-button type="submit" [disabled]="busy()">
            @if (busy()) {
              <mat-spinner diameter="20" />
            } @else {
              {{ 'login.submit' | translate }}
            }
          </button>
        </form>
      }

      @if (step() === 'enrol') {
        <div class="login-card">
          <h1>{{ 'login.enrolTitle' | translate }}</h1>
          <p class="muted">{{ 'login.enrolHint' | translate }}</p>
          @if (enrolment(); as enrolment) {
            <img
              class="login-qr"
              [src]="'data:image/png;base64,' + enrolment.qrPngBase64"
              [alt]="'login.enrolQrAlt' | translate"
            />
            <p class="muted">{{ enrolment.account }}</p>
            @if (enrolment.recoveryCodes.length) {
              <h2>{{ 'login.recoveryCodesTitle' | translate }}</h2>
              <p class="form-error">{{ 'login.recoveryCodesOnce' | translate }}</p>
              <ul class="recovery-codes">
                @for (code of enrolment.recoveryCodes; track code) {
                  <li>{{ code }}</li>
                }
              </ul>
            } @else {
              <p class="muted">{{ 'login.recoveryCodesShownBefore' | translate }}</p>
            }
          }
          <button mat-flat-button type="button" (click)="step.set('verify')">
            {{ 'login.enrolDone' | translate }}
          </button>
        </div>
      }

      @if (step() === 'verify') {
        <form class="login-card" [formGroup]="codeForm" (ngSubmit)="submitCode()" novalidate>
          <h1>{{ 'login.totpTitle' | translate }}</h1>
          <p class="muted">{{ 'login.totpHint' | translate }}</p>

          @if (useRecoveryCode()) {
            <mat-form-field appearance="outline">
              <mat-label>{{ 'login.recoveryCode' | translate }}</mat-label>
              <input matInput type="text" dir="ltr" formControlName="code" autocomplete="one-time-code" />
            </mat-form-field>
          } @else {
            <mat-form-field appearance="outline">
              <mat-label>{{ 'login.totpCode' | translate }}</mat-label>
              <input
                matInput
                type="text"
                dir="ltr"
                inputmode="numeric"
                formControlName="code"
                autocomplete="one-time-code"
              />
            </mat-form-field>
          }

          @if (error()) {
            <p class="form-error" role="alert">{{ error() | translate }}</p>
          }
          <button mat-flat-button type="submit" [disabled]="busy()">
            @if (busy()) {
              <mat-spinner diameter="20" />
            } @else {
              {{ 'login.submit' | translate }}
            }
          </button>
          <button mat-button type="button" (click)="toggleRecoveryCode()">
            {{ (useRecoveryCode() ? 'login.useAuthenticator' : 'login.useRecoveryCode') | translate }}
          </button>
        </form>
      }
    </div>
  `,
  styles: `
    /* QA C-11: the card's width is capped at the screen minus its margins, but its own 32px side padding was added on
       top of that, so at 390px the card was wider than the screen and its rounded corners were cut off. */
    .login-card {
      box-sizing: border-box;
    }

    /* The subtitle names the platform, and the name is one word to the reader: at phone width it was breaking between
       "Dr" and "booking", leaving "booking" alone on a line of its own. */
    .product-name {
      white-space: nowrap;
    }

    /* At 390px, where the Arabic subtitle is longest, the line has to hold the whole sentence: 16px needed 323px of a
       294px card. */
    .login-subtitle {
      font-size: 14px;
    }

    /* The submit button's focus was a tinted state layer, which on a filled button is the same purple as the button:
       nothing to see. The language button next to it shows its focus, so both now carry the same ring. */
    .login-page button:focus-visible {
      outline: 3px solid var(--c-brand);
      outline-offset: 2px;
    }
  `,
})
export class Login {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly platform = inject(PlatformService);
  protected readonly languages = inject(LanguageService);

  /** The Dr. lockup in the language currently shown: Latin for English, Arabic for Arabic. */
  protected readonly lockup = computed(
    () => `/branding/lockup-${this.languages.language() === 'ar' ? 'arabic' : 'latin'}-onlight.svg`,
  );

  protected readonly step = signal<Step>('credentials');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly enrolment = signal<ConsoleEnrolment | null>(null);
  protected readonly useRecoveryCode = signal(false);
  private challengeToken = '';

  protected readonly form = this.fb.nonNullable.group({
    // QA C-10: a string that is not an email was sent to the server, which answered "the email or password is
    // incorrect" and left the supervisor guessing which field was wrong.
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected readonly codeForm = this.fb.nonNullable.group({
    code: ['', [Validators.required]],
  });

  protected submitCredentials(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      // Each field says what is wrong with it; one line above the button told the supervisor nothing (QA C-10).
      this.error.set(null);
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();
    this.auth.start(email, password).subscribe({
      next: (challenge) => {
        this.challengeToken = challenge.challengeToken;
        if (challenge.nextStep !== 'enrol') {
          this.busy.set(false);
          this.step.set('verify');
          return;
        }

        this.auth.enrol(challenge.challengeToken).subscribe({
          next: (enrolment) => {
            this.busy.set(false);
            this.enrolment.set(enrolment);
            this.step.set('enrol');
          },
          error: (e: unknown) => this.fail(e),
        });
      },
      error: (e: unknown) => this.fail(e),
    });
  }

  protected submitCode(): void {
    this.codeForm.markAllAsTouched();
    if (this.codeForm.invalid) {
      this.error.set('errors.VALIDATION_FAILED');
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    const code = this.codeForm.getRawValue().code.trim();
    const request = this.useRecoveryCode()
      ? this.auth.verifyWithRecoveryCode(this.challengeToken, code)
      : this.auth.verify(this.challengeToken, code);
    request.subscribe({
      next: () => {
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        void this.router.navigateByUrl(
          returnUrl && returnUrl.startsWith('/') ? returnUrl : '/clinics',
        );
      },
      error: (e: unknown) => this.fail(e),
    });
  }

  protected toggleRecoveryCode(): void {
    this.useRecoveryCode.update((on) => !on);
    this.codeForm.reset({ code: '' });
    this.error.set(null);
  }

  private fail(e: unknown): void {
    this.busy.set(false);
    this.error.set(LOGIN_ERRORS[errorCode(e)] ?? 'errors.UNKNOWN');
  }
}

// What the backend can answer on this screen, said in the admin's language rather than as a code.
const LOGIN_ERRORS: Record<string, string> = {
  NETWORK: 'errors.NETWORK',
  UNAUTHORIZED: 'errors.INVALID_CREDENTIALS',
  SESSION_EXPIRED: 'errors.SESSION_EXPIRED',
  OTP_INVALID: 'errors.OTP_INVALID',
  RATE_LIMITED: 'errors.RATE_LIMITED',
  VALIDATION_FAILED: 'errors.VALIDATION_FAILED',
};
