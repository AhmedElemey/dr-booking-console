import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { ConsoleApi } from '../../core/api/console.api';
import { HomeOfferRow, HomeOfferState } from '../../core/api/models';
import { LanguageService } from '../../core/i18n/language.service';
import { localized } from '../../core/i18n/localized';
import { ToastService } from '../../core/http/toast.service';

/** A display window the console is editing, as the two date fields hold it. */
interface PeriodDraft {
  startsOn: string;
  endsOn: string;
}

/**
 * The home screen's offers. A clinic's coupon works in booking the moment it is made, but the home screen is the
 * platform's own shop window, so this page decides which offers appear there, in what order, and for how long.
 */
@Component({
  selector: 'app-offers-page',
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
        <h1>{{ 'offers.title' | translate }}</h1>
        <p class="muted">{{ 'offers.subtitle' | translate }}</p>
      </div>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'offers.state' | translate }}</mat-label>
        <mat-select [ngModel]="state()" (ngModelChange)="stateChanged($event)" name="state">
          <mat-option value="">{{ 'offers.anyState' | translate }}</mat-option>
          <mat-option value="Pending">{{ 'offers.pending' | translate }}</mat-option>
          <mat-option value="Approved">{{ 'offers.approved' | translate }}</mat-option>
          <mat-option value="Hidden">{{ 'offers.hidden' | translate }}</mat-option>
        </mat-select>
      </mat-form-field>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (!loading() && offers().length === 0) {
      <div class="empty">
        <mat-icon>campaign</mat-icon>
        <p>{{ 'offers.empty' | translate }}</p>
      </div>
    }

    <div class="offer-list">
      @for (offer of offers(); track offer.id) {
        <article class="offer-row" [class.is-hidden]="offer.state === 'Hidden'">
          <div class="offer-head">
            <span class="offer-discount">
              {{ offer.discountType === 'Percent' ? offer.value + '%' : offer.value + ' ' + ('offers.egp' | translate) }}
            </span>
            <strong class="offer-title">{{ title(offer) }}</strong>
            <code class="offer-code">{{ offer.code }}</code>
            <span class="offer-state" [attr.data-state]="offer.state">{{ stateLabel(offer.state) | translate }}</span>
          </div>

          <p class="offer-meta">
            <span>{{ clinicName(offer) }}</span>
            <span>{{ 'offers.couponDates' | translate: { from: offer.validFrom, to: offer.validTo } }}</span>
            <span>{{ 'offers.position' | translate: { order: offer.sortOrder } }}</span>
          </p>

          <div class="offer-period">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>{{ 'offers.startsOn' | translate }}</mat-label>
              <input
                matInput
                type="date"
                [ngModel]="draftFor(offer).startsOn"
                (ngModelChange)="setDraft(offer.id, { startsOn: $event })"
                [name]="'starts-' + offer.id"
              />
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>{{ 'offers.endsOn' | translate }}</mat-label>
              <input
                matInput
                type="date"
                [ngModel]="draftFor(offer).endsOn"
                (ngModelChange)="setDraft(offer.id, { endsOn: $event })"
                [name]="'ends-' + offer.id"
              />
            </mat-form-field>
            <button mat-button type="button" [disabled]="saving() === offer.id" (click)="savePeriod(offer)">
              <mat-icon>event_available</mat-icon>{{ 'offers.savePeriod' | translate }}
            </button>
          </div>

          <div class="offer-actions">
            <button
              mat-flat-button
              type="button"
              [disabled]="offer.state === 'Approved' || saving() === offer.id"
              (click)="approve(offer)"
            >
              <mat-icon>check</mat-icon>{{ 'offers.approve' | translate }}
            </button>
            <button
              mat-button
              type="button"
              [disabled]="offer.state === 'Hidden' || saving() === offer.id"
              (click)="hide(offer)"
            >
              <mat-icon>visibility_off</mat-icon>{{ 'offers.hide' | translate }}
            </button>
            <button
              mat-button
              type="button"
              [disabled]="saving() === offer.id"
              (click)="move(offer, -10)"
              [attr.aria-label]="'offers.moveUp' | translate"
            >
              <mat-icon>arrow_upward</mat-icon>
            </button>
            <button
              mat-button
              type="button"
              [disabled]="saving() === offer.id"
              (click)="move(offer, 10)"
              [attr.aria-label]="'offers.moveDown' | translate"
            >
              <mat-icon>arrow_downward</mat-icon>
            </button>
            @if (offer.decidedBy) {
              <span class="offer-decided">{{ 'offers.decidedBy' | translate: { who: offer.decidedBy } }}</span>
            }
          </div>
        </article>
      }
    </div>
  `,
  styles: `
    .offer-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .offer-row {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 16px;
      border: 1px solid var(--mat-sys-outline-variant, #e0e0e0);
      border-radius: 12px;
      background: var(--mat-sys-surface, #fff);
    }

    .offer-row.is-hidden {
      opacity: 0.65;
    }

    .offer-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .offer-discount {
      font-weight: 700;
    }

    .offer-title {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }

    .offer-code {
      padding: 2px 8px;
      border: 1px dashed currentColor;
      border-radius: 6px;
      font-weight: 700;
      letter-spacing: 0.08em;
    }

    .offer-state[data-state='Approved'] {
      color: #1b7f5a;
      font-weight: 700;
    }

    .offer-state[data-state='Pending'] {
      color: #a36a00;
      font-weight: 700;
    }

    .offer-state[data-state='Hidden'] {
      color: #8a8a8a;
      font-weight: 700;
    }

    .offer-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin: 0;
      color: var(--mat-sys-on-surface-variant, #5f6368);
      font-size: 0.875rem;
    }

    .offer-period,
    .offer-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .offer-period mat-form-field {
      inline-size: 160px;
    }

    .offer-decided {
      color: var(--mat-sys-on-surface-variant, #5f6368);
      font-size: 0.8125rem;
    }

    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 48px 0;
      color: var(--mat-sys-on-surface-variant, #5f6368);
    }

    @media (max-width: 600px) {
      .offer-period mat-form-field {
        inline-size: 100%;
      }
    }
  `,
})
export class OffersPage {
  private readonly api = inject(ConsoleApi);
  private readonly toast = inject(ToastService);
  private readonly languages = inject(LanguageService);

  protected readonly offers = signal<HomeOfferRow[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal<string | null>(null);
  protected readonly state = signal<HomeOfferState | ''>('');
  private readonly drafts = signal<Record<string, PeriodDraft>>({});

  protected readonly approved = computed(
    () => this.offers().filter((offer) => offer.state === 'Approved').length,
  );

  constructor() {
    void this.load();
  }

  protected title(offer: HomeOfferRow): string {
    return localized(this.languages.language(), offer.titleAr, offer.titleEn);
  }

  protected clinicName(offer: HomeOfferRow): string {
    if (!offer.clinicId) {
      return '';
    }

    return localized(
      this.languages.language(),
      offer.clinicNameAr ?? '',
      offer.clinicNameEn ?? '',
    );
  }

  protected stateLabel(state: HomeOfferState): string {
    return `offers.${state.toLowerCase()}`;
  }

  protected draftFor(offer: HomeOfferRow): PeriodDraft {
    return this.drafts()[offer.id] ?? { startsOn: this.dateOf(offer.startsAt), endsOn: this.dateOf(offer.endsAt) };
  }

  protected setDraft(id: string, change: Partial<PeriodDraft>): void {
    const current = this.drafts()[id] ?? { startsOn: '', endsOn: '' };
    this.drafts.update((all) => ({ ...all, [id]: { ...current, ...change } }));
  }

  protected stateChanged(state: HomeOfferState | ''): void {
    this.state.set(state);
    void this.load();
  }

  protected async approve(offer: HomeOfferRow): Promise<void> {
    await this.run(offer, this.api.approveOffer(offer.id), 'offers.approvedSaved');
  }

  protected async hide(offer: HomeOfferRow): Promise<void> {
    await this.run(offer, this.api.hideOffer(offer.id), 'offers.hiddenSaved');
  }

  /** Ten apart, the same spacing the migration used, so one press always moves an offer past its neighbour. */
  protected async move(offer: HomeOfferRow, by: number): Promise<void> {
    await this.run(offer, this.api.orderOffer(offer.id, Math.max(0, offer.sortOrder + by)), 'offers.orderSaved');
  }

  protected async savePeriod(offer: HomeOfferRow): Promise<void> {
    const draft = this.draftFor(offer);
    const startsAt = draft.startsOn ? `${draft.startsOn}T00:00:00Z` : null;
    // A day the console names as the end means the whole of that day, so the offer is on the home screen until midnight.
    const endsAt = draft.endsOn ? `${draft.endsOn}T23:59:59Z` : null;
    await this.run(offer, this.api.setOfferPeriod(offer.id, startsAt, endsAt), 'offers.periodSaved');
  }

  private async run(
    offer: HomeOfferRow,
    request: ReturnType<ConsoleApi['approveOffer']>,
    messageKey: string,
  ): Promise<void> {
    this.saving.set(offer.id);
    try {
      const saved = await new Promise<HomeOfferRow>((resolve, reject) =>
        request.subscribe({ next: resolve, error: reject }),
      );
      this.offers.update((all) => all.map((row) => (row.id === saved.id ? saved : row)));
      this.drafts.update((all) => {
        const rest = { ...all };
        delete rest[saved.id];
        return rest;
      });
      this.toast.success(messageKey);
    } catch {
      // The interceptor has already said what went wrong; the page keeps the row as it was.
    } finally {
      this.saving.set(null);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const page = await new Promise<{ items: HomeOfferRow[] }>((resolve, reject) =>
        this.api.homeOffers(this.state() || null).subscribe({ next: resolve, error: reject }),
      );
      this.offers.set(page.items);
    } catch {
      this.offers.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  private dateOf(value: string | null): string {
    return value ? value.slice(0, 10) : '';
  }
}
