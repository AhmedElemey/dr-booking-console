import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { ConsoleApi } from '../../core/api/console.api';
import {
  ClinicSignupApprovalResult,
  ClinicSignupRequest,
  ClinicSignupStatus,
} from '../../core/api/models';
import { formatEgyptPhone } from '../../core/format/phone';
import { ToastService } from '../../core/http/toast.service';
import { LanguageService } from '../../core/i18n/language.service';
import { localized } from '../../core/i18n/localized';
import { ClinicRequestApproveDialog } from './clinic-request-approve-dialog';

/**
 * The doctors' «register your clinic» requests (CS2). A doctor who is new to the product sends a request from the
 * website or the app, and this page is the only place it is decided: approving creates the clinic and its owner, and a
 * refusal keeps the request with the reason, the admin's name and the time.
 *
 * A number that already belongs to a patient account is called first (the owner's decision of 28 Dec): the request
 * carries that fact, the row says so, and the approval dialog will not send until the call is confirmed.
 */
@Component({
  selector: 'app-clinic-requests-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    TranslatePipe,
  ],
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'clinicRequests.title' | translate }}</h1>
        <p class="muted">{{ 'clinicRequests.subtitle' | translate }}</p>
      </div>
      <div class="filters">
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinicRequests.status' | translate }}</mat-label>
          <mat-select [ngModel]="status()" (ngModelChange)="statusChanged($event)" name="status">
            <mat-option value="">{{ 'clinicRequests.anyStatus' | translate }}</mat-option>
            <mat-option value="pending">{{ 'clinicRequests.pending' | translate }}</mat-option>
            <mat-option value="approved">{{ 'clinicRequests.approved' | translate }}</mat-option>
            <mat-option value="rejected">{{ 'clinicRequests.rejected' | translate }}</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
    </div>

    @if (pendingCount() > 0) {
      <p class="pending-count">{{ 'clinicRequests.waiting' | translate: { count: pendingCount() } }}</p>
    }

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (failed()) {
      <p class="error" role="alert">{{ 'clinicRequests.unavailable' | translate }}</p>
    }

    @if (!loading() && !failed() && rows().length === 0) {
      <div class="empty">
        <mat-icon>how_to_reg</mat-icon>
        <p>{{ 'clinicRequests.empty' | translate }}</p>
      </div>
    }

    <div class="request-list">
      @for (row of rows(); track row.id) {
        <article class="request-row">
          <div class="row-head">
            <strong class="doctor-name">{{ doctorName(row) }}</strong>
            <span class="row-state" [attr.data-state]="row.status">
              {{ stateKey(row.status) | translate }}
            </span>
            @if (row.status === 'pending' && row.phoneHasPatientAccount) {
              <span class="row-state" data-state="patient-account">
                <mat-icon inline>info</mat-icon>{{ 'clinicRequests.patientAccount' | translate }}
              </span>
            }
          </div>

          <p class="row-meta">
            <span dir="ltr">{{ 'clinicRequests.phone' | translate: { phone: phone(row) } }}</span>
            <span>{{ 'clinicRequests.syndicate' | translate: { number: row.syndicateNumber } }}</span>
            <span>{{ 'clinicRequests.specialty' | translate: { name: specialtyName(row) } }}</span>
            <span>{{ 'clinicRequests.clinicName' | translate: { name: clinicName(row) } }}</span>
            <span>{{ place(row) }}</span>
            <span>{{ 'clinicRequests.submittedAt' | translate: { at: submittedAt(row) } }}</span>
          </p>

          @if (row.note) {
            <p class="row-note">{{ 'clinicRequests.note' | translate: { note: row.note } }}</p>
          }

          @if (row.status === 'pending' && row.phoneHasPatientAccount) {
            <p class="row-hint">{{ 'clinicRequests.patientAccountHint' | translate }}</p>
          }

          @if (row.status !== 'pending') {
            <p class="row-meta decided">
              @if (decidedBy(row); as who) {
                <span>{{ 'clinicRequests.decidedBy' | translate: { who } }}</span>
              }
              @if (row.decidedAt) {
                <span>{{ 'clinicRequests.decidedAt' | translate: { at: decidedAt(row) } }}</span>
              }
            </p>
          }

          @if (row.rejectReason) {
            <p class="row-note">{{ 'clinicRequests.reason' | translate: { reason: row.rejectReason } }}</p>
          }

          @if (row.status === 'pending') {
            <div class="row-actions">
              <button
                mat-flat-button
                type="button"
                [disabled]="saving() === row.id"
                (click)="approve(row)"
              >
                <mat-icon>check</mat-icon>{{ 'clinicRequests.approve' | translate }}
              </button>
              <button
                mat-button
                type="button"
                [disabled]="saving() === row.id"
                (click)="startReject(row)"
              >
                <mat-icon>close</mat-icon>{{ 'clinicRequests.reject' | translate }}
              </button>
            </div>
          }

          @if (rejecting() === row.id) {
            <div class="reject-form">
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="reject-reason">
                <mat-label>{{ 'clinicRequests.rejectReasonLabel' | translate }}</mat-label>
                <input
                  matInput
                  maxlength="500"
                  [ngModel]="rejectReason()"
                  (ngModelChange)="rejectReason.set($event)"
                  name="rejectReason"
                />
              </mat-form-field>
              <button mat-flat-button type="button" [disabled]="saving() === row.id" (click)="reject(row)">
                {{ 'clinicRequests.reject' | translate }}
              </button>
              <button mat-button type="button" (click)="cancelReject()">
                {{ 'common.cancel' | translate }}
              </button>
            </div>
            <p class="muted reject-hint">{{ 'clinicRequests.rejectHint' | translate }}</p>
          }
        </article>
      }
    </div>

    @if (totalCount() > pageSize) {
      <div class="pager">
        <button mat-button type="button" [disabled]="page() === 1" (click)="goToPage(page() - 1)">
          <mat-icon>chevron_right</mat-icon>{{ 'paginator.previousPage' | translate }}
        </button>
        <span>{{ 'paginator.range' | translate: { start: rangeStart(), end: rangeEnd(), total: totalCount() } }}</span>
        <button mat-button type="button" [disabled]="page() >= pages()" (click)="goToPage(page() + 1)">
          {{ 'paginator.nextPage' | translate }}<mat-icon>chevron_left</mat-icon>
        </button>
      </div>
    }
  `,
  styles: `
    .page-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }

    .filters {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }

    .pending-count {
      margin: 0 0 12px;
      font-weight: 600;
    }

    .error {
      color: var(--mat-sys-error);
    }

    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 32px 0;
      color: var(--mat-sys-on-surface-variant, #555);
    }

    .request-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .request-row {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 16px;
      border: 1px solid var(--mat-sys-outline-variant, #e0e0e0);
      border-radius: 12px;
      background: var(--mat-sys-surface, #fff);
    }

    .row-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .doctor-name {
      font-size: 1.05rem;
    }

    .row-state {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.8rem;
      background: var(--mat-sys-surface-variant, #f1f1f1);
    }

    .row-state[data-state='approved'] {
      background: #dff3e4;
    }

    .row-state[data-state='rejected'] {
      background: #fbe0e0;
    }

    /* The call the admin has to make is the one thing on the row that must not be missed, so it is marked, not styled
       like the status chip beside it. */
    .row-state[data-state='patient-account'] {
      background: #fff1d6;
      font-weight: 600;
    }

    .row-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin: 0;
      color: var(--mat-sys-on-surface-variant, #555);
      font-size: 0.85rem;
    }

    .row-meta.decided {
      color: var(--mat-sys-on-surface, #222);
    }

    .row-note {
      margin: 0;
      font-size: 0.9rem;
    }

    .row-hint {
      margin: 0;
      font-size: 0.85rem;
    }

    .row-actions,
    .reject-form {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .reject-reason {
      flex: 1 1 260px;
    }

    .reject-hint {
      margin: 0;
      font-size: 0.8rem;
    }

    .pager {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      margin-top: 12px;
    }
  `,
})
export class ClinicRequestsPage {
  private readonly api = inject(ConsoleApi);
  private readonly toast = inject(ToastService);
  private readonly languages = inject(LanguageService);
  private readonly dialog = inject(MatDialog);

  /** Pending first: the page opens on the work waiting for a decision, not on the archive. */
  readonly status = signal<ClinicSignupStatus | ''>('pending');
  readonly rows = signal<ClinicSignupRequest[]>([]);
  readonly pendingCount = signal(0);
  readonly totalCount = signal(0);
  readonly page = signal(1);
  readonly pageSize = 20;
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly saving = signal<string | null>(null);
  readonly rejecting = signal<string | null>(null);
  readonly rejectReason = signal('');
  /** The console's accounts by id, so a decision names the admin who made it instead of a GUID (owner decision 4). */
  private readonly adminNames = signal<Record<string, string>>({});

  readonly pages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize)));

  readonly rangeStart = computed(() =>
    this.totalCount() === 0 ? 0 : (this.page() - 1) * this.pageSize + 1,
  );

  readonly rangeEnd = computed(() => Math.min(this.page() * this.pageSize, this.totalCount()));

  constructor() {
    void this.load();
    this.loadAdminNames();
  }

  doctorName(row: ClinicSignupRequest): string {
    return localized(this.languages.language(), row.doctorNameAr, row.doctorNameEn);
  }

  clinicName(row: ClinicSignupRequest): string {
    return localized(this.languages.language(), row.clinicNameAr, row.clinicNameEn);
  }

  specialtyName(row: ClinicSignupRequest): string {
    return localized(this.languages.language(), row.specialtyNameAr, row.specialtyNameEn);
  }

  /** The governorate and the city the doctor chose, as one line, in the language the page is read in. */
  place(row: ClinicSignupRequest): string {
    const lang = this.languages.language();
    const governorate = localized(lang, row.governorateNameAr, row.governorateNameEn);
    const city = localized(lang, row.cityNameAr, row.cityNameEn);
    return [governorate, city].filter(Boolean).join(' · ');
  }

  /** The number grouped the way the rest of the console shows one; the API stores it in E.164. */
  phone(row: ClinicSignupRequest): string {
    return formatEgyptPhone(row.phone);
  }

  stateKey(status: ClinicSignupStatus): string {
    return `clinicRequests.${status}`;
  }

  submittedAt(row: ClinicSignupRequest): string {
    return this.when(row.createdAt);
  }

  decidedAt(row: ClinicSignupRequest): string {
    return row.decidedAt ? this.when(row.decidedAt) : '';
  }

  /** Who decided a request, by name. An account that has since been deleted leaves the line out, not a raw id. */
  decidedBy(row: ClinicSignupRequest): string {
    return row.decidedByAdminId ? (this.adminNames()[row.decidedByAdminId] ?? '') : '';
  }

  statusChanged(value: ClinicSignupStatus | ''): void {
    this.status.set(value);
    this.page.set(1);
    this.cancelReject();
    void this.load();
  }

  goToPage(page: number): void {
    this.page.set(page);
    void this.load();
  }

  startReject(row: ClinicSignupRequest): void {
    this.rejecting.set(row.id);
    this.rejectReason.set('');
  }

  cancelReject(): void {
    this.rejecting.set(null);
    this.rejectReason.set('');
  }

  /**
   * The approval is a form, not a button: the clinic's own fields come from the request, the admin adds the address, and
   * a patient's number is only approved after the call is confirmed. The dialog decides what it sends.
   */
  async approve(row: ClinicSignupRequest): Promise<void> {
    const created = await firstValueFrom(
      this.dialog
        .open<ClinicRequestApproveDialog, ClinicSignupRequest, ClinicSignupApprovalResult | null>(
          ClinicRequestApproveDialog,
          { data: row },
        )
        .afterClosed(),
    );
    if (!created) return;
    this.toast.success('clinicRequests.approvedToast');
    await this.load();
  }

  async reject(row: ClinicSignupRequest): Promise<void> {
    // The API refuses a reason shorter than three characters, so the page refuses it first, under the field.
    const reason = this.rejectReason().trim();
    if (reason.length < 3) {
      this.toast.error('clinicRequests.rejectReasonRequired');
      return;
    }

    this.saving.set(row.id);
    try {
      await firstValueFrom(this.api.rejectClinicSignup(row.id, reason));
      this.toast.success('clinicRequests.rejectedToast');
      this.cancelReject();
      await this.load();
    } catch {
      // The interceptor already said what the API refused.
    } finally {
      this.saving.set(null);
    }
  }

  /** The admins list is read once: a failure only costs the names on decided rows, so it never blocks the page. */
  private loadAdminNames(): void {
    this.api.admins().subscribe({
      next: (list) => {
        const names: Record<string, string> = {};
        for (const admin of list.admins) names[admin.id] = admin.fullName || admin.phone;
        this.adminNames.set(names);
      },
      error: () => this.adminNames.set({}),
    });
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const page = await firstValueFrom(
        this.api.clinicSignupRequests(this.status() || null, this.page(), this.pageSize),
      );
      this.rows.set(page.items);
      this.pendingCount.set(page.pendingCount);
      this.totalCount.set(page.totalCount);
      this.failed.set(false);
    } catch {
      this.rows.set([]);
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  private when(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? ''
      : date.toLocaleString(this.languages.language() === 'ar' ? 'ar-EG' : 'en-GB');
  }
}
