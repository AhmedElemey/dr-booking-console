import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';

import { firstValueFrom } from 'rxjs';

import { ConsoleApi } from '../../core/api/console.api';
import { ClinicStatsRow, PlatformStats } from '../../core/api/models';
import { LanguageService } from '../../core/i18n/language.service';
import { localized } from '../../core/i18n/localized';

/**
 * The platform's numbers on one page (F11). It reads `GET /api/v1/console/stats` and nothing else, and it shows what
 * that endpoint answers: the totals over a range of Cairo days, and a row per clinic that had a booking in the range.
 * No patient is named anywhere on this page because the endpoint cannot name one.
 * The range starts as the last 30 days ending today, Cairo time, which is the same default the endpoint uses.
 */
@Component({
  selector: 'app-stats-page',
  imports: [
    FormsModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    TranslatePipe,
  ],
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'stats.title' | translate }}</h1>
        <p class="muted">{{ 'stats.subtitle' | translate }}</p>
      </div>
    </div>

    <div class="filters">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'stats.from' | translate }}</mat-label>
        <input matInput type="date" [ngModel]="from()" (ngModelChange)="fromChanged($event)" name="from" />
      </mat-form-field>

      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'stats.to' | translate }}</mat-label>
        <input matInput type="date" [ngModel]="to()" (ngModelChange)="toChanged($event)" name="to" />
      </mat-form-field>
    </div>

    @if (rangeProblem(); as problem) {
      <p class="range-problem" role="alert">
        {{ (problem === 'backwards' ? 'stats.rangeBackwards' : 'stats.rangeTooLong') | translate }}
      </p>
    }

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (stats(); as figures) {
      <section class="totals" [attr.aria-label]="'stats.totalsLabel' | translate">
        <article class="figure">
          <span class="figure-label">{{ 'stats.bookingsCreated' | translate }}</span>
          <strong class="figure-value">{{ figures.totals.bookingsCreated }}</strong>
        </article>
        <article class="figure">
          <span class="figure-label">{{ 'stats.completed' | translate }}</span>
          <strong class="figure-value">{{ figures.totals.completed }}</strong>
        </article>
        <article class="figure">
          <span class="figure-label">{{ 'stats.cancelledByPatient' | translate }}</span>
          <strong class="figure-value">{{ figures.totals.cancelledByPatient }}</strong>
        </article>
        <article class="figure">
          <span class="figure-label">{{ 'stats.cancelledByClinic' | translate }}</span>
          <strong class="figure-value">{{ figures.totals.cancelledByClinic }}</strong>
        </article>
        <article class="figure">
          <span class="figure-label">{{ 'stats.noShow' | translate }}</span>
          <strong class="figure-value">{{ figures.totals.noShow }}</strong>
        </article>
        <article class="figure">
          <span class="figure-label">{{ 'stats.noShowRate' | translate }}</span>
          <strong class="figure-value">{{ percent(figures.totals.noShowRate) }}</strong>
        </article>
        <article class="figure">
          <span class="figure-label">{{ 'stats.clinicsWithBookings' | translate }}</span>
          <strong class="figure-value">{{ figures.totals.clinicsWithBookings }}</strong>
        </article>
        <article class="figure">
          <span class="figure-label">{{ 'stats.newPatients' | translate }}</span>
          <strong class="figure-value">{{ figures.totals.newPatients }}</strong>
        </article>
        <article class="figure">
          <span class="figure-label">{{ 'stats.publishedDoctorsNow' | translate }}</span>
          <strong class="figure-value">{{ figures.totals.publishedDoctorsNow }}</strong>
        </article>
      </section>

      @if (figures.clinics.length === 0) {
        <div class="empty">
          <mat-icon>insights</mat-icon>
          <p>{{ 'stats.empty' | translate }}</p>
        </div>
      } @else {
        <table class="clinic-table">
          <thead>
            <tr>
              <th scope="col">{{ 'stats.clinic' | translate }}</th>
              <th scope="col">{{ 'stats.bookingsCreated' | translate }}</th>
              <th scope="col">{{ 'stats.completed' | translate }}</th>
              <th scope="col">{{ 'stats.cancelledByPatient' | translate }}</th>
              <th scope="col">{{ 'stats.cancelledByClinic' | translate }}</th>
              <th scope="col">{{ 'stats.noShow' | translate }}</th>
              <th scope="col">{{ 'stats.noShowRate' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of figures.clinics; track row.clinicId) {
              <tr>
                <td>{{ nameOf(row) }}</td>
                <td>{{ row.bookingsCreated }}</td>
                <td>{{ row.completed }}</td>
                <td>{{ row.cancelledByPatient }}</td>
                <td>{{ row.cancelledByClinic }}</td>
                <td>{{ row.noShow }}</td>
                <td>{{ percent(row.noShowRate) }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    }
  `,
  styles: [
    `
      .page-head {
        margin-bottom: 16px;
      }
      h1 {
        margin: 0 0 4px;
      }
      .muted {
        margin: 0;
        opacity: 0.7;
      }
      .filters {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 16px;
      }
      .totals {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 12px;
        margin-bottom: 24px;
      }
      .figure {
        border: 1px solid var(--mat-sys-outline-variant, #d6d6d6);
        border-radius: 12px;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .figure-label {
        font-size: 13px;
        opacity: 0.75;
      }
      .figure-value {
        font-size: 22px;
        line-height: 1.2;
      }
      .clinic-table {
        width: 100%;
        border-collapse: collapse;
      }
      .clinic-table th,
      .clinic-table td {
        text-align: start;
        padding: 10px 12px;
        border-bottom: 1px solid var(--mat-sys-outline-variant, #e2e2e2);
      }
      .clinic-table th {
        font-weight: 600;
        font-size: 13px;
        opacity: 0.8;
      }
      .range-problem {
    color: var(--mat-sys-error, #b3261e);
    margin: 0 0 1rem;
  }

  .empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        padding: 32px 0;
        opacity: 0.75;
      }
    `,
  ],
})
export class StatsPage implements OnInit {
  /** The endpoint answers 400 past this many days, so the page does not ask: it says so instead. */
  protected static readonly MaxRangeDays = 366;

  private readonly api = inject(ConsoleApi);

  protected readonly languages = inject(LanguageService);

  /** The first Cairo day of the range, `yyyy-MM-dd`. */
  protected readonly from = signal('');

  /** The last Cairo day of the range, inclusive. */
  protected readonly to = signal('');

  protected readonly loading = signal(false);

  /** What the endpoint answered, or null before the first answer. */
  protected readonly stats = signal<PlatformStats | null>(null);

  /** Why the range the page is holding cannot be asked for, or null when it can. */
  protected readonly rangeProblem = signal<'backwards' | 'tooLong' | null>(null);

  // Only the newest answer lands: a range changed twice quickly must not show the first answer over the second.
  private sequence = 0;

  constructor() {
    const today = this.todayInCairo();
    this.to.set(today);
    this.from.set(this.shiftDays(today, -29));
  }

  ngOnInit(): void {
    void this.load();
  }

  protected fromChanged(value: string): void {
    this.from.set(value);
    this.reload();
  }

  protected toChanged(value: string): void {
    this.to.set(value);
    this.reload();
  }

  // A range the endpoint would refuse is not sent at all: the page says what is wrong with it, and the figures it was
  // showing go, because they belong to a range the page is no longer asking about.
  private reload(): void {
    const from = this.from();
    const to = this.to();
    if (!from || !to) {
      return;
    }

    if (from > to) {
      this.rangeProblem.set('backwards');
      this.stats.set(null);
      return;
    }

    if (this.daysBetween(from, to) > StatsPage.MaxRangeDays) {
      this.rangeProblem.set('tooLong');
      this.stats.set(null);
      return;
    }

    this.rangeProblem.set(null);
    void this.load();
  }

  // Both dates are `yyyy-MM-dd`, so the day count is whole days and needs no timezone of its own.
  private daysBetween(from: string, to: string): number {
    return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  }

  protected nameOf(row: ClinicStatsRow): string {
    return localized(this.languages.language(), row.nameAr, row.nameEn);
  }

  /** The endpoint answers a share between 0 and 1; the page shows it as a percentage with one decimal. */
  protected percent(rate: number): string {
    return `${(rate * 100).toFixed(1)}%`;
  }

  private async load(): Promise<void> {
    const from = this.from();
    const to = this.to();
    if (!from || !to) {
      return;
    }

    const mine = ++this.sequence;
    this.loading.set(true);
    try {
      const answer = await firstValueFrom(this.api.stats(from, to));
      if (mine === this.sequence) {
        this.stats.set(answer);
      }
    } catch {
      // The interceptor has already said what went wrong. The figures go: a number left on screen after a failed load
      // reads as the answer for the range that is selected now.
      if (mine === this.sequence) {
        this.stats.set(null);
      }
    } finally {
      if (mine === this.sequence) {
        this.loading.set(false);
      }
    }
  }

  // Today's date in Cairo, as `yyyy-MM-dd`: the console is read from anywhere, and the range is the platform's own day.
  private todayInCairo(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }

  private shiftDays(day: string, days: number): string {
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }
}
