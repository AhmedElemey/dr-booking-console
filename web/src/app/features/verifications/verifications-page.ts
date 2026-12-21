import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { firstValueFrom } from 'rxjs';

import { ConsoleApi } from '../../core/api/console.api';
import { DoctorVerification, DoctorVerificationStatus } from '../../core/api/models';
import { LanguageService } from '../../core/i18n/language.service';
import { localized } from '../../core/i18n/localized';
import { ToastService } from '../../core/http/toast.service';

/**
 * The doctors' papers. A doctor or his clinic sends the syndicate number and a photo of the card, and this page is the
 * only place they are approved or refused: the switch that shows the badge is the console's, and the reason written here
 * is what the doctor reads when he is asked to send his papers again.
 */
@Component({
  selector: 'app-verifications-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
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
        <h1>{{ 'verifications.title' | translate }}</h1>
        <p class="muted">{{ 'verifications.subtitle' | translate }}</p>
      </div>
      <div class="filters">
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'verifications.status' | translate }}</mat-label>
          <mat-select [ngModel]="status()" (ngModelChange)="statusChanged($event)" name="status">
            <mat-option value="">{{ 'verifications.anyStatus' | translate }}</mat-option>
            <mat-option value="pending">{{ 'verifications.pending' | translate }}</mat-option>
            <mat-option value="approved">{{ 'verifications.approved' | translate }}</mat-option>
            <mat-option value="rejected">{{ 'verifications.rejected' | translate }}</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-checkbox [ngModel]="needsReview()" (ngModelChange)="reviewChanged($event)" name="needsReview">
          {{ 'verifications.needsReviewOnly' | translate }}
        </mat-checkbox>
      </div>
    </div>

    @if (pendingCount() > 0) {
      <p class="pending-count">{{ 'verifications.waiting' | translate: { count: pendingCount() } }}</p>
    }

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (!loading() && rows().length === 0) {
      <div class="empty">
        <mat-icon>verified_user</mat-icon>
        <p>{{ 'verifications.empty' | translate }}</p>
      </div>
    }

    <div class="verification-list">
      @for (row of rows(); track row.id) {
        <article class="verification-row" [class.is-selected]="selected()?.id === row.id">
          <div class="row-head">
            <strong class="doctor-name">{{ doctorName(row) }}</strong>
            <span class="clinic-name">{{ clinicName(row) }}</span>
            <span class="row-state" [attr.data-state]="row.status">{{ stateLabel(row.status) | translate }}</span>
            @if (row.needsReview) {
              <span class="row-state" data-state="review">{{ 'verifications.needsReview' | translate }}</span>
            } @else if (row.verified) {
              <span class="row-state" data-state="verified">{{ 'verifications.verified' | translate }}</span>
            }
          </div>

          <p class="row-meta">
            <span>{{ 'verifications.syndicate' | translate: { number: row.syndicateNumber } }}</span>
            <span>{{ 'verifications.submittedAt' | translate: { at: submittedAt(row) } }}</span>
            @if (row.submittedByName) {
              <span>{{ 'verifications.submittedBy' | translate: { who: row.submittedByName } }}</span>
            }
            @if (row.reviewedAt) {
              <span>{{ 'verifications.reviewedAt' | translate: { at: reviewedAt(row) } }}</span>
            }
          </p>

          @if (row.rejectReason) {
            <p class="row-note">{{ 'verifications.reason' | translate: { reason: row.rejectReason } }}</p>
          }

          <div class="row-actions">
            <button mat-button type="button" (click)="open(row)">
              <mat-icon>image</mat-icon>{{ 'verifications.openCard' | translate }}
            </button>
            @if (row.status === 'pending') {
              <button mat-flat-button type="button" [disabled]="saving() === row.id" (click)="approve(row)">
                <mat-icon>check</mat-icon>{{ 'verifications.approve' | translate }}
              </button>
            }
          </div>

          @if (selected()?.id === row.id) {
            <div class="card-panel">
              @if (cardLoading()) {
                <mat-progress-bar mode="indeterminate" />
              } @else if (cardUrl()) {
                <img class="card-image" [src]="cardUrl()" [alt]="'verifications.cardAlt' | translate" />
              } @else {
                <p class="muted">{{ 'verifications.cardUnavailable' | translate }}</p>
              }

              @if (row.status === 'pending') {
                <div class="reject-form">
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="reject-reason">
                    <mat-label>{{ 'verifications.rejectReason' | translate }}</mat-label>
                    <input
                      matInput
                      maxlength="500"
                      [ngModel]="rejectReason()"
                      (ngModelChange)="rejectReason.set($event)"
                      name="rejectReason"
                    />
                  </mat-form-field>
                  <button
                    mat-button
                    type="button"
                    [disabled]="saving() === row.id"
                    (click)="reject(row)"
                  >
                    <mat-icon>close</mat-icon>{{ 'verifications.reject' | translate }}
                  </button>
                </div>
                <p class="muted reject-hint">{{ 'verifications.rejectHint' | translate }}</p>
              }
            </div>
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

    .verification-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .verification-row {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 16px;
      border: 1px solid var(--mat-sys-outline-variant, #e0e0e0);
      border-radius: 12px;
      background: var(--mat-sys-surface, #fff);
    }

    .verification-row.is-selected {
      border-color: var(--mat-sys-primary, #3f3ccf);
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
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.8rem;
      background: var(--mat-sys-surface-variant, #f1f1f1);
    }

    .row-state[data-state='approved'],
    .row-state[data-state='verified'] {
      background: #dff3e4;
    }

    .row-state[data-state='rejected'] {
      background: #fbe0e0;
    }

    .row-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin: 0;
      color: var(--mat-sys-on-surface-variant, #555);
      font-size: 0.85rem;
    }

    .row-note {
      margin: 0;
      font-size: 0.9rem;
    }

    .row-actions,
    .reject-form {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .card-panel {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 8px;
    }

    /* The card is read on a phone screen at the desk, so it is shown whole rather than cropped. */
    .card-image {
      max-width: 100%;
      max-height: 480px;
      object-fit: contain;
      border-radius: 8px;
      border: 1px solid var(--mat-sys-outline-variant, #e0e0e0);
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
export class VerificationsPage implements OnDestroy {
  private readonly api = inject(ConsoleApi);
  private readonly toast = inject(ToastService);
  private readonly languages = inject(LanguageService);

  readonly status = signal<DoctorVerificationStatus | ''>('pending');
  readonly needsReview = signal(false);
  readonly rows = signal<DoctorVerification[]>([]);
  readonly pendingCount = signal(0);
  readonly totalCount = signal(0);
  readonly page = signal(1);
  readonly pageSize = 20;
  readonly loading = signal(false);
  readonly saving = signal<string | null>(null);
  readonly selected = signal<DoctorVerification | null>(null);
  readonly cardUrl = signal<string | null>(null);
  readonly cardLoading = signal(false);
  readonly rejectReason = signal('');

  readonly pages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize)));

  readonly rangeStart = computed(() => (this.totalCount() === 0 ? 0 : (this.page() - 1) * this.pageSize + 1));

  readonly rangeEnd = computed(() => Math.min(this.page() * this.pageSize, this.totalCount()));

  constructor() {
    void this.load();
  }

  ngOnDestroy(): void {
    this.releaseCard();
  }

  doctorName(row: DoctorVerification): string {
    return localized(this.languages.language(), row.doctorNameAr, row.doctorNameEn);
  }

  clinicName(row: DoctorVerification): string {
    return localized(this.languages.language(), row.clinicNameAr, row.clinicNameEn);
  }

  stateLabel(status: DoctorVerificationStatus): string {
    return `verifications.${status}`;
  }

  submittedAt(row: DoctorVerification): string {
    return this.when(row.submittedAt);
  }

  reviewedAt(row: DoctorVerification): string {
    return row.reviewedAt ? this.when(row.reviewedAt) : '';
  }

  statusChanged(value: DoctorVerificationStatus | ''): void {
    this.status.set(value);
    this.page.set(1);
    void this.load();
  }

  reviewChanged(value: boolean): void {
    this.needsReview.set(value);
    this.page.set(1);
    void this.load();
  }

  goToPage(page: number): void {
    this.page.set(page);
    void this.load();
  }

  async open(row: DoctorVerification): Promise<void> {
    if (this.selected()?.id === row.id) {
      this.selected.set(null);
      this.releaseCard();
      return;
    }

    this.selected.set(row);
    this.rejectReason.set('');
    this.releaseCard();
    this.cardLoading.set(true);
    try {
      const blob = await firstValueFrom(this.api.doctorVerificationCard(row.id));
      this.cardUrl.set(URL.createObjectURL(blob));
    } catch {
      // The card failed to load: the panel says so rather than showing a broken image.
      this.cardUrl.set(null);
    } finally {
      this.cardLoading.set(false);
    }
  }

  async approve(row: DoctorVerification): Promise<void> {
    this.saving.set(row.id);
    try {
      await firstValueFrom(this.api.approveDoctorVerification(row.id));
      this.toast.success('verifications.approvedSaved');
      await this.load();
    } catch {
      // The interceptor already told the page what went wrong.
    } finally {
      this.saving.set(null);
    }
  }

  async reject(row: DoctorVerification): Promise<void> {
    const reason = this.rejectReason().trim();
    if (!reason) {
      this.toast.error('verifications.rejectReasonRequired');
      return;
    }

    this.saving.set(row.id);
    try {
      await firstValueFrom(this.api.rejectDoctorVerification(row.id, reason));
      this.toast.success('verifications.rejectedSaved');
      this.rejectReason.set('');
      await this.load();
    } catch {
      // The interceptor already told the page what went wrong.
    } finally {
      this.saving.set(null);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const page = await firstValueFrom(
        this.api.doctorVerifications(this.status() || null, this.needsReview(), this.page(), this.pageSize),
      );
      this.rows.set(page.items);
      this.pendingCount.set(page.pendingCount);
      this.totalCount.set(page.totalCount);
      if (this.selected() && !page.items.some((row) => row.id === this.selected()?.id)) {
        this.selected.set(null);
        this.releaseCard();
      }
    } catch {
      this.rows.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  private releaseCard(): void {
    const url = this.cardUrl();
    if (url) {
      URL.revokeObjectURL(url);
    }

    this.cardUrl.set(null);
  }

  private when(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? ''
      : date.toLocaleString(this.languages.language() === 'ar' ? 'ar-EG' : 'en-GB');
  }
}
