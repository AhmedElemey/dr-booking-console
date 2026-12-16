import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { ConsoleApi } from '../../core/api/console.api';
import { PlatformAdmin } from '../../core/api/models';
import { errorCode } from '../../core/http/error-codes';
import { formatEgyptPhone } from '../../core/format/phone';
import { PhonePipe } from '../../core/format/phone.pipe';
import { ToastService } from '../../core/http/toast.service';
import { ConfirmData, ConfirmDialog } from '../../shared/confirm-dialog';

/**
 * The console's own accounts: who may open it, and whether their second factor is set up. A deactivated account keeps
 * its row (the audit trail names it) and loses the door.
 *
 * The page asks the backend what it supports instead of guessing: a backend without these routes answers 404, and the
 * page says so plainly rather than showing buttons that could never work.
 */
@Component({
  selector: 'app-admins-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    TranslatePipe,
    PhonePipe,
  ],
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'admins.title' | translate }}</h1>
        <p class="muted">{{ 'admins.subtitle' | translate }}</p>
      </div>
      @if (!unsupported()) {
        <button mat-flat-button type="button" (click)="toggleForm()">
          <mat-icon>{{ adding() ? 'close' : 'person_add' }}</mat-icon>
          {{ (adding() ? 'common.cancel' : 'admins.add') | translate }}
        </button>
      }
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (unsupported()) {
      <section class="clinic-card stack">
        <p class="muted">{{ 'admins.unsupported' | translate }}</p>
      </section>
    }

    @if (adding() && !unsupported()) {
      <form class="clinic-card stack" (ngSubmit)="create()" novalidate>
        <h2>{{ 'admins.add' | translate }}</h2>
        <div class="member-form">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'admins.email' | translate }}</mat-label>
            <input
              matInput
              type="email"
              dir="ltr"
              [(ngModel)]="draft.email"
              name="email"
              required
              email
              #emailCtrl="ngModel"
            />
            @if (emailCtrl.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            } @else if (emailCtrl.hasError('email')) {
              <mat-error>{{ 'validation.email' | translate }}</mat-error>
            }
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'admins.name' | translate }}</mat-label>
            <input matInput [(ngModel)]="draft.fullName" name="fullName" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'admins.phone' | translate }}</mat-label>
            <input
              matInput
              type="tel"
              dir="ltr"
              [(ngModel)]="draft.phone"
              name="phone"
              placeholder="+201000000000"
              required
              #phoneCtrl="ngModel"
            />
            @if (phoneCtrl.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            }
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'admins.password' | translate }}</mat-label>
            <input
              matInput
              type="password"
              dir="ltr"
              [(ngModel)]="draft.password"
              name="password"
              autocomplete="new-password"
              required
              minlength="12"
              #passwordCtrl="ngModel"
            />
            @if (passwordCtrl.hasError('minlength')) {
              <mat-error>{{ 'validation.passwordLength' | translate }}</mat-error>
            } @else {
              <mat-hint>{{ 'admins.passwordHint' | translate }}</mat-hint>
            }
          </mat-form-field>
        </div>
        <button mat-flat-button type="submit" [disabled]="saving() || !draftComplete()">
          {{ 'admins.create' | translate }}
        </button>
      </form>
    }

    @if (!loading() && !unsupported() && admins().length === 0) {
      <div class="empty">
        <mat-icon>admin_panel_settings</mat-icon>
        <p>{{ 'admins.empty' | translate }}</p>
      </div>
    }

    @if (admins().length > 0) {
      <section class="clinic-card stack">
        <div class="admin-row admin-row-head">
          <span>{{ 'admins.name' | translate }}</span>
          <span>{{ 'admins.phone' | translate }}</span>
          <span>{{ 'admins.authenticator' | translate }}</span>
          <span>{{ 'admins.status' | translate }}</span>
          <span></span>
        </div>
        @for (admin of admins(); track admin.id) {
          <div class="admin-row">
            <span class="admin-identity">
              <!-- QA C-31: on the phone card the name, the email and the «أنت» badge fell into one run and read as
                   "Moonlight أنت Admin". Each part is its own line, every part is isolated from the page direction,
                   and the fallback for an admin with no name and no email is their number. The number's direction
                   sits on the number itself, so the cell's own label still reads with the page. -->
              <strong [attr.dir]="admin.fullName || admin.email ? null : 'ltr'"
                ><bdi>{{ shownName(admin) }}</bdi></strong
              >
              @if (admin.email) {
                <small class="muted" dir="ltr"><bdi>{{ admin.email }}</bdi></small>
              }
              @if (admin.id === currentAdminId()) {
                <small class="status-chip">{{ 'admins.you' | translate }}</small>
              }
            </span>
            <span [attr.data-label]="'admins.phone' | translate"
              ><bdi dir="ltr">{{ admin.phone | phone }}</bdi></span
            >
            <span class="chips" [attr.data-label]="'admins.authenticator' | translate">
              @if (admin.authenticatorEnabledAt) {
                <small class="status-chip">{{ 'admins.enrolled' | translate }}</small>
                <small class="muted"
                  >{{ 'admins.recoveryCodes' | translate }}: {{ admin.recoveryCodesLeft }}</small
                >
              } @else {
                <small class="status-chip off">{{ 'admins.notEnrolled' | translate }}</small>
              }
            </span>
            <span [attr.data-label]="'admins.status' | translate">
              <small class="status-chip" [class.off]="!admin.isActive">
                {{ (admin.isActive ? 'admins.active' : 'admins.inactive') | translate }}
              </small>
            </span>
            <span class="actions">
              @if (admin.id === currentAdminId()) {
                <small class="muted">{{ 'admins.cannotDeactivateSelf' | translate }}</small>
              } @else if (admin.isActive) {
                <button mat-button type="button" (click)="setActive(admin, false)">
                  {{ 'admins.deactivate' | translate }}
                </button>
              } @else {
                <button mat-button type="button" (click)="setActive(admin, true)">
                  {{ 'admins.activate' | translate }}
                </button>
              }
            </span>
          </div>
        }
      </section>
    }
  `,
  styles: `
    /* QA C-14: the enrolled chip and the recovery-code count are two elements in one cell and had no space between
       them, so the row read "EnrolledRecovery codes left: 10". */
    .chips {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 8px;
    }

    .admin-row {
      display: grid;
      grid-template-columns: 2fr 1fr 1.2fr 0.8fr 1.2fr;
      gap: 12px;
      align-items: center;
      padding: 10px 0;
      border-bottom: 1px solid var(--c-border);
    }
    .admin-row:last-child {
      border-bottom: none;
    }
    /* A long address or a sentence in Arabic must wrap inside its column, not widen the page. */
    .admin-row > * {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .admin-row-head {
      font-weight: 500;
      color: var(--c-muted);
      border-bottom: 1px solid var(--c-border);
    }
    .admin-identity {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .admin-row .actions {
      display: flex;
      justify-content: flex-end;
      gap: 4px;
    }

    /* QA N-08: at 390 the five columns squeezed instead of adapting - headers broke inside words, the mobile number
       broke mid-digit and the address letter by letter. The row becomes a card and each cell names itself. */
    @media (max-width: 600px) {
      /* QA C-32: the card rule below sets display block on .admin-row with the same specificity as the
         display-none rule on .admin-row-head, and it came later, so the header row kept rendering as an empty card
         above the admins. The two classes together outrank it wherever the rules sit. */
      .admin-row.admin-row-head {
        display: none;
      }
      .admin-row {
        display: block;
        border: 1px solid var(--c-border);
        border-radius: 12px;
        padding: 12px;
        margin-bottom: 12px;
      }
      .admin-row:last-child {
        border-bottom: 1px solid var(--c-border);
      }
      .admin-row > * {
        display: block;
        overflow-wrap: normal;
        word-break: normal;
        padding: 2px 0;
      }
      /* QA C-31: the identity is three parts (name, email, «أنت») and they keep their own lines on the card, so the
         name never runs into the badge or into the address. */
      .admin-row > .admin-identity {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        padding: 0 0 4px;
      }
      .admin-row > *[data-label]::before {
        content: attr(data-label) ': ';
        color: var(--c-muted);
        font-weight: 500;
      }
      .admin-row .actions {
        justify-content: flex-start;
        margin-top: 6px;
      }
    }
  `,
})
export class AdminsPage {
  private readonly api = inject(ConsoleApi);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);

  protected readonly admins = signal<PlatformAdmin[]>([]);
  protected readonly currentAdminId = signal<string | null>(null);
  protected readonly loading = signal(true);
  /** The backend has no account routes: the page says so instead of offering buttons that cannot work. */
  protected readonly unsupported = signal(false);
  protected readonly adding = signal(false);
  protected readonly saving = signal(false);
  protected draft = emptyDraft();

  constructor() {
    void this.load();
  }

  /** The name to show: the admin's own, else their email, else their number in the product's phone form. */
  protected shownName(admin: PlatformAdmin): string {
    return admin.fullName || admin.email || formatEgyptPhone(admin.phone);
  }

  protected toggleForm(): void {
    this.adding.update((open) => !open);
    if (!this.adding()) this.draft = emptyDraft();
  }

  /** The API wants an address, a number and a password of the twelve characters the sign-in enforces. */
  protected draftComplete(): boolean {
    const draft = this.draft;
    return (
      draft.email.trim().includes('@') &&
      draft.phone.trim().length > 0 &&
      draft.password.length >= 12
    );
  }

  protected async create(): Promise<void> {
    if (this.saving() || !this.draftComplete()) return;
    this.saving.set(true);
    try {
      const created = await firstValueFrom(
        this.api.createAdmin({
          email: this.draft.email.trim(),
          phone: this.draft.phone.trim(),
          fullName: this.draft.fullName.trim() || null,
          password: this.draft.password,
        }),
      );
      this.admins.update((list) => [...list, created]);
      this.draft = emptyDraft();
      this.adding.set(false);
      this.toast.success('admins.created');
    } catch (error) {
      // EMAIL_TAKEN, PHONE_TAKEN and the field errors name the problem; the toast shows it.
      this.toast.error(error);
    } finally {
      this.saving.set(false);
    }
  }

  protected async setActive(admin: PlatformAdmin, active: boolean): Promise<void> {
    if (!active) {
      const data: ConfirmData = {
        titleKey: 'admins.deactivateTitle',
        messageKey: 'admins.deactivateMessage',
        confirmKey: 'admins.deactivate',
        params: { email: admin.email ?? admin.phone },
      };
      const confirmed = await firstValueFrom(
        this.dialog
          .open<ConfirmDialog, ConfirmData, boolean>(ConfirmDialog, { data })
          .afterClosed(),
      );
      if (!confirmed) return;
    }

    try {
      const updated = await firstValueFrom(
        active ? this.api.activateAdmin(admin.id) : this.api.deactivateAdmin(admin.id),
      );
      this.admins.update((list) => list.map((a) => (a.id === updated.id ? updated : a)));
    } catch (error) {
      this.toast.error(error);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const page = await firstValueFrom(this.api.admins());
      this.admins.set(page.admins);
      this.currentAdminId.set(page.currentAdminId);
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

function emptyDraft(): { email: string; fullName: string; phone: string; password: string } {
  return { email: '', fullName: '', phone: '', password: '' };
}
