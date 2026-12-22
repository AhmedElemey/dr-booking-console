import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ConsoleApi } from '../../core/api/console.api';
import { PlatformSettlement, PlatformSettlementRow } from '../../core/api/models';
import { LanguageService } from '../../core/i18n/language.service';
import { localized } from '../../core/i18n/localized';
import { fieldErrorsByField, knownApiMessageKey } from '../../core/http/error-codes';
import { ToastService } from '../../core/http/toast.service';

/**
 * What the platform's own coupons cost it, by coupon and clinic: the money the platform owes the clinics for the offers it
 * funded. A clinic's own coupons never appear here, because that discount is the clinic's.
 */
@Component({
  selector: 'app-platform-settlement-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'settlement.title' | translate }}</h1>
        <p class="muted">{{ 'settlement.subtitle' | translate }}</p>
      </div>
    </div>

    <div class="range">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'settlement.from' | translate }}</mat-label>
        <input matInput type="date" [attr.lang]="dateLanguage()" [ngModel]="from()" (ngModelChange)="from.set($event)" name="from" />
        @for (message of fieldError('from'); track message) {
          <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
        }
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'settlement.to' | translate }}</mat-label>
        <input matInput type="date" [attr.lang]="dateLanguage()" [ngModel]="to()" (ngModelChange)="to.set($event)" name="to" />
        @for (message of fieldError('to'); track message) {
          <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
        }
      </mat-form-field>
      <button mat-flat-button type="button" (click)="load()">
        <mat-icon>search</mat-icon>{{ 'settlement.show' | translate }}
      </button>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (!loading() && rows().length === 0) {
      <div class="empty">
        <mat-icon>receipt_long</mat-icon>
        <p>{{ 'settlement.empty' | translate }}</p>
      </div>
    }

    @if (rows().length > 0) {
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">{{ 'settlement.coupon' | translate }}</th>
              <th scope="col">{{ 'settlement.clinic' | translate }}</th>
              <th scope="col">{{ 'settlement.redemptions' | translate }}</th>
              <th scope="col">{{ 'settlement.discount' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.couponId + '-' + row.clinicId) {
              <tr>
                <td [attr.data-label]="'settlement.coupon' | translate">
                  <code class="ltr-text">{{ row.code }}</code>
                  <span class="title">{{ title(row) }}</span>
                </td>
                <td [attr.data-label]="'settlement.clinic' | translate">{{ clinicName(row) }}</td>
                <td class="num" [attr.data-label]="'settlement.redemptions' | translate">{{ row.redemptions }}</td>
                <td class="num" [attr.data-label]="'settlement.discount' | translate">{{ money(row.discountEgp) }}</td>
              </tr>
            }
            <tr class="total">
              <td [attr.data-label]="'settlement.coupon' | translate">{{ 'settlement.total' | translate }}</td>
              <td></td>
              <td class="num" [attr.data-label]="'settlement.redemptions' | translate">{{ settlement()?.redemptions }}</td>
              <td class="num" [attr.data-label]="'settlement.discount' | translate">
                {{ money(settlement()?.discountEgp) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    .range {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
    }

    .title {
      margin-inline-start: 8px;
    }

    tr.total td {
      font-weight: 600;
    }

    .field-error {
      color: var(--mat-sys-error);
    }

    .empty {
      text-align: center;
      padding: 48px 16px;
      color: var(--mat-sys-on-surface-variant, #666);
    }
  `,
})
export class PlatformSettlementPage {
  private readonly api = inject(ConsoleApi);
  private readonly toast = inject(ToastService);
  private readonly languages = inject(LanguageService);
  private readonly translate = inject(TranslateService);

  protected readonly rows = signal<PlatformSettlementRow[]>([]);
  protected readonly settlement = signal<PlatformSettlement | null>(null);
  protected readonly loading = signal(false);
  protected readonly from = signal(this.dayOffset(-30));
  protected readonly to = signal(this.dayOffset(0));
  /** The reason the API gave for one end of the period, shown under that field (item 11). */
  protected readonly fieldErrors = signal<Record<string, string[]>>({});

  constructor() {
    this.load();
  }

  protected load(): void {
    const from = this.from();
    const to = this.to();
    if (!from || !to) {
      return;
    }

    this.fieldErrors.set({});
    this.loading.set(true);
    this.api.platformSettlement(from, to).subscribe({
      next: (settlement) => {
        this.settlement.set(settlement);
        this.rows.set(settlement.rows);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        // A refused period names the end it refuses: that reason belongs under the field, not in a toast.
        const byField = fieldErrorsByField(error);
        this.fieldErrors.set(byField);
        if (Object.keys(byField).length === 0) {
          this.toast.error(error);
        }
      },
    });
  }

  /** The reasons the API gave for one end of the period, in the console's language where it has its own wording. */
  protected fieldError(field: string): string[] {
    return (this.fieldErrors()[field] ?? []).map((message) => {
      const key = knownApiMessageKey(message);
      return key ? this.translate.instant(key) : message;
    });
  }

  protected title(row: PlatformSettlementRow): string {
    return localized(this.languages.language(), row.titleAr, row.titleEn);
  }

  // The date field's format is the browser's, and it reads the element's language where the browser honours it.
  protected dateLanguage(): string {
    return this.languages.language();
  }

  protected clinicName(row: PlatformSettlementRow): string {
    return localized(this.languages.language(), row.clinicNameAr ?? '', row.clinicNameEn ?? '');
  }

  protected money(value: number | null | undefined): string {
    return `${(value ?? 0).toFixed(2)} ${this.translate.instant('settlement.egp')}`;
  }

  private dayOffset(days: number): string {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return date.toISOString().slice(0, 10);
  }
}
