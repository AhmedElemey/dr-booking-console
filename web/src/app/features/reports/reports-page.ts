import { ConsoleDatePipe, consoleDate } from '../../core/i18n/console-date.pipe';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { firstValueFrom } from 'rxjs';

import { ConsoleApi } from '../../core/api/console.api';
import { Clinic, ClinicReportCounts, ClinicReportRow, ClinicReportState } from '../../core/api/models';
import { LanguageService } from '../../core/i18n/language.service';
import { localized } from '../../core/i18n/localized';
import { ToastService } from '../../core/http/toast.service';
import { ReportStatusDialog, ReportStatusData, ReportStatusResult } from './report-status-dialog';

/**
 * What patients said about the clinics. This page is the only place a report exists: the clinic it is about has no route,
 * no screen and no export that reaches it, so the clinic never learns who reported it or that a report was sent. The
 * console reads it, writes its own note and moves it through new, reviewed and closed.
 */
@Component({
  selector: 'app-reports-page',
  imports: [
    ConsoleDatePipe,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    RouterLink,
    TranslatePipe,
  ],
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'reports.title' | translate }}</h1>
        <p class="muted">{{ 'reports.subtitle' | translate }}</p>
      </div>
      <span class="new-chip" [class.is-zero]="counts().new === 0" [attr.aria-label]="'reports.newLabel' | translate">
        <mat-icon>mark_email_unread</mat-icon>
        {{ 'reports.newCount' | translate: { count: counts().new } }}
      </span>
    </div>

    <div class="filters">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'reports.state' | translate }}</mat-label>
        <mat-select [ngModel]="state()" (ngModelChange)="stateChanged($event)" name="state">
          <mat-option value="">{{ 'reports.anyState' | translate }}</mat-option>
          <mat-option value="New">{{ 'reports.states.New' | translate }}</mat-option>
          <mat-option value="Reviewed">{{ 'reports.states.Reviewed' | translate }}</mat-option>
          <mat-option value="Closed">{{ 'reports.states.Closed' | translate }}</mat-option>
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'reports.clinic' | translate }}</mat-label>
        <mat-select [ngModel]="clinicId()" (ngModelChange)="clinicChanged($event)" name="clinic">
          <mat-option value="">{{ 'reports.anyClinic' | translate }}</mat-option>
          @for (clinic of clinics(); track clinic.id) {
            <mat-option [value]="clinic.id">{{ nameOf(clinic) }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'reports.from' | translate }}</mat-label>
        <input matInput type="date" [ngModel]="from()" (ngModelChange)="fromChanged($event)" name="from" />
      </mat-form-field>

      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'reports.to' | translate }}</mat-label>
        <input matInput type="date" [ngModel]="to()" (ngModelChange)="toChanged($event)" name="to" />
      </mat-form-field>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (!loading() && reports().length === 0) {
      <div class="empty">
        <mat-icon>inbox</mat-icon>
        <p>{{ 'reports.empty' | translate }}</p>
      </div>
    }

    <div class="report-list">
      @for (report of reports(); track report.id) {
        <article class="report-row" [attr.data-state]="report.status">
          <div class="report-head">
            <strong class="report-clinic">{{ clinicName(report) }}</strong>
            <span class="report-reason">{{ reasonKey(report.reason) | translate }}</span>
            <span class="report-state" [attr.data-state]="report.status">
              {{ 'reports.states.' + report.status | translate }}
            </span>
            <time class="report-when">{{ report.createdAt | consoleDate }}</time>
          </div>

          @if (report.details) {
            <p class="report-details">{{ report.details }}</p>
          }

          <p class="report-meta">
            <span>{{ 'reports.patient' | translate: { name: report.patientName || '—' } }}</span>
            <span class="report-phone" dir="ltr">{{ report.patientPhone }}</span>
            <span>{{ 'reports.week' | translate: { week: weekLabel(report) } }}</span>
            @if (report.handledBy) {
              <span>{{ 'reports.handled' | translate: { who: report.handledBy } }}</span>
            }
          </p>

          @if (report.internalNote) {
            <p class="report-note">{{ 'reports.noteLine' | translate: { note: report.internalNote } }}</p>
          }

          <div class="report-actions">
            @if (report.status !== 'Reviewed') {
              <button mat-button type="button" [disabled]="saving() === report.id" (click)="move(report, 'Reviewed')">
                <mat-icon>visibility</mat-icon>
                {{ 'reports.markReviewed' | translate }}
              </button>
            }
            @if (report.status !== 'Closed') {
              <button mat-button type="button" [disabled]="saving() === report.id" (click)="move(report, 'Closed')">
                <mat-icon>task_alt</mat-icon>
                {{ 'reports.markClosed' | translate }}
              </button>
            }
            @if (report.status !== 'New') {
              <button mat-button type="button" [disabled]="saving() === report.id" (click)="move(report, 'New')">
                <mat-icon>undo</mat-icon>
                {{ 'reports.markNew' | translate }}
              </button>
            }
            @if (report.clinicSlug) {
              <a mat-button [routerLink]="['/clinics', report.clinicId]">{{ 'reports.openClinic' | translate }}</a>
            }
          </div>
        </article>
      }
    </div>

    <mat-paginator
      class="reports-paginator"
      [length]="total()"
      [pageSize]="pageSize()"
      [pageIndex]="page() - 1"
      [pageSizeOptions]="[20, 50]"
      (page)="turn($event)"
      [attr.aria-label]="'reports.title' | translate"
    />
  `,
  styles: [
    `
      .page-head {
        display: flex;
        align-items: start;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
      }
      .new-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 999px;
        background: var(--mat-sys-primary-container, #e5e4ff);
        color: var(--mat-sys-on-primary-container, #1b1a5c);
        font-weight: 600;
      }
      .new-chip.is-zero {
        background: var(--mat-sys-surface-container, #eeeef4);
        color: var(--mat-sys-on-surface-variant, #4b4b57);
      }
      .filters {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        margin-block: 12px;
      }
      .empty {
        display: grid;
        place-items: center;
        gap: 8px;
        padding: 48px 0;
        color: var(--mat-sys-on-surface-variant, #4b4b57);
      }
      .report-list {
        display: grid;
        gap: 12px;
      }
      .report-row {
        border: 1px solid var(--mat-sys-outline-variant, #d5d5e0);
        border-radius: 12px;
        padding: 12px 16px;
      }
      .report-row[data-state='Closed'] {
        opacity: 0.75;
      }
      .report-head {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .report-clinic {
        font-weight: 600;
      }
      .report-state {
        padding: 2px 10px;
        border-radius: 999px;
        background: var(--mat-sys-surface-container, #eeeef4);
        font-size: 12px;
      }
      .report-state[data-state='New'] {
        background: var(--mat-sys-primary-container, #e5e4ff);
      }
      .report-when {
        margin-inline-start: auto;
        color: var(--mat-sys-on-surface-variant, #4b4b57);
        font-size: 12px;
      }
      .report-details {
        margin: 8px 0 0;
      }
      .report-meta {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        margin: 8px 0 0;
        color: var(--mat-sys-on-surface-variant, #4b4b57);
        font-size: 13px;
      }
      .report-note {
        margin: 8px 0 0;
        font-size: 13px;
      }
      .report-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 8px;
      }
    `,
  ],
})
export class ReportsPage {
  private readonly api = inject(ConsoleApi);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly languages = inject(LanguageService);

  protected readonly reports = signal<ClinicReportRow[]>([]);
  protected readonly counts = signal<ClinicReportCounts>({ new: 0, reviewed: 0, closed: 0, total: 0 });
  protected readonly clinics = signal<Clinic[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal<string | null>(null);
  protected readonly state = signal<ClinicReportState | ''>('');
  protected readonly clinicId = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(20);
  protected readonly total = signal(0);

  constructor() {
    void this.loadClinics();
    void this.load();
  }

  protected nameOf(clinic: Clinic): string {
    return localized(this.languages.language(), clinic.nameAr, clinic.nameEn);
  }

  protected clinicName(report: ClinicReportRow): string {
    return localized(this.languages.language(), report.clinicNameAr, report.clinicNameEn);
  }

  /** The week the report covers, in the console's date format: the same formatter the pipe uses (item 12). */
  protected weekLabel(report: ClinicReportRow): string {
    return consoleDate(report.weekStart, 'mediumDate', this.languages.language());
  }

  /** The reason is one of the fixed list, so its label is a translation key of its own. */
  protected reasonKey(reason: string): string {
    return `reports.reasons.${reason}`;
  }

  protected stateChanged(state: ClinicReportState | ''): void {
    this.state.set(state);
    this.page.set(1);
    void this.load();
  }

  protected clinicChanged(clinicId: string): void {
    this.clinicId.set(clinicId);
    this.page.set(1);
    void this.load();
  }

  protected fromChanged(from: string): void {
    this.from.set(from);
    this.page.set(1);
    void this.load();
  }

  protected toChanged(to: string): void {
    this.to.set(to);
    this.page.set(1);
    void this.load();
  }

  protected turn(event: PageEvent): void {
    this.page.set(event.pageIndex + 1);
    this.pageSize.set(event.pageSize);
    void this.load();
  }

  /**
   * Moving a report: the note is the console's own record, so the dialog asks for it once and the row takes the answer.
   * The counts are reloaded with the list, because the menu counter reads them.
   */
  protected async move(report: ClinicReportRow, status: ClinicReportState): Promise<void> {
    const result = await firstValueFrom(
      this.dialog
        .open<ReportStatusDialog, ReportStatusData, ReportStatusResult | null>(ReportStatusDialog, {
          data: { clinic: this.clinicName(report), reasonKey: this.reasonKey(report.reason), status },
          width: '480px',
        })
        .afterClosed(),
    );
    if (!result) {
      return;
    }

    this.saving.set(report.id);
    try {
      const saved = await firstValueFrom(this.api.setReportStatus(report.id, result.status, result.note));
      this.reports.update((all) => all.map((row) => (row.id === saved.id ? saved : row)));
      this.toast.success('reports.statusSaved');
      await this.loadCounts();
    } catch {
      // The interceptor has already said what went wrong; the row keeps the state it had.
    } finally {
      this.saving.set(null);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const [page, counts] = await Promise.all([
        firstValueFrom(
          this.api.reports(
            {
              status: this.state() || undefined,
              clinicId: this.clinicId() || undefined,
              from: this.from() || undefined,
              to: this.to() || undefined,
            },
            this.page(),
            this.pageSize(),
          ),
        ),
        firstValueFrom(this.api.reportCounts()),
      ]);
      this.reports.set(page.items);
      this.total.set(page.totalCount);
      this.counts.set(counts);
    } catch {
      this.reports.set([]);
      this.total.set(0);
    } finally {
      this.loading.set(false);
    }
  }

  private async loadCounts(): Promise<void> {
    try {
      this.counts.set(await firstValueFrom(this.api.reportCounts()));
    } catch {
      // The counter keeps the number it had; the list is what the admin is reading.
    }
  }

  private async loadClinics(): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.clinics(1, 100));
      this.clinics.set(page.items);
    } catch {
      this.clinics.set([]);
    }
  }
}
