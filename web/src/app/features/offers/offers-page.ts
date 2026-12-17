import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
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
import { HomeOfferRow, HomeOfferState } from '../../core/api/models';
import { LanguageService } from '../../core/i18n/language.service';
import { localized } from '../../core/i18n/localized';
import { ToastService } from '../../core/http/toast.service';
import { OfferHideData, OfferHideDialog } from './offer-hide-dialog';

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

    <input
      #bannerInput
      type="file"
      accept="image/jpeg,image/png,image/webp"
      class="hidden-input"
      (change)="uploadBanner($event)"
    />

    <div class="offer-list">
      @for (offer of ordered(); track offer.id) {
        <article class="offer-row" [class.is-hidden]="offer.state === 'Hidden'">
          <div class="offer-head">
            <span class="offer-discount">
              {{ offer.discountType === 'Percent' ? offer.value + '%' : offer.value + ' ' + ('offers.egp' | translate) }}
            </span>
            <strong class="offer-title">{{ title(offer) }}</strong>
            <code class="offer-code">{{ offer.code }}</code>
            <span class="offer-state" [attr.data-state]="offer.state">{{ stateLabel(offer.state) | translate }}</span>
          </div>

          @if (offer.bannerUrl) {
            <img class="offer-banner" [src]="offer.bannerUrl" [alt]="'offers.bannerAlt' | translate" />
          }

          @if (offer.decisionNote) {
            <p class="offer-note">{{ 'offers.decisionNote' | translate: { note: offer.decisionNote } }}</p>
          }

          <p class="offer-meta">
            @if (offer.platformOffer) {
              <span>
                {{ 'offers.platformOffer' | translate }} ·
                {{
                  (offer.appliesToAllClinics ? 'offers.allClinics' : 'offers.selectedClinics')
                    | translate: { count: offer.clinicCount ?? 0 }
                }}
              </span>
            } @else {
              <span>{{ clinicName(offer) }}</span>
            }
            <span>{{ 'offers.couponDates' | translate: { from: offer.validFrom, to: offer.validTo } }}</span>
            <span>{{ 'offers.position' | translate: { order: offer.sortOrder } }}</span>
          </p>

          <div class="offer-period">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>{{ 'offers.startsOn' | translate }}</mat-label>
              <input
                matInput
                type="date"
                [attr.lang]="dateLanguage()"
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
                [attr.lang]="dateLanguage()"
                [ngModel]="draftFor(offer).endsOn"
                (ngModelChange)="setDraft(offer.id, { endsOn: $event })"
                [name]="'ends-' + offer.id"
              />
            </mat-form-field>
            <button mat-button type="button" [disabled]="saving() === offer.id" (click)="savePeriod(offer)">
              <mat-icon>event_available</mat-icon>{{ 'offers.savePeriod' | translate }}
            </button>
          </div>

          <p class="muted banner-hint">{{ 'offers.bannerHint' | translate }}</p>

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
              (click)="pickBanner(offer)"
            >
              <mat-icon>add_photo_alternate</mat-icon>{{ 'offers.bannerAdd' | translate }}
            </button>
            @if (offer.bannerUrl) {
              <button
                mat-button
                type="button"
                [disabled]="saving() === offer.id"
                (click)="removeBanner(offer)"
              >
                <mat-icon>hide_image</mat-icon>{{ 'offers.bannerRemove' | translate }}
              </button>
            }
            <button
              mat-button
              type="button"
              [disabled]="saving() === offer.id || !canMove(offer, -1)"
              (click)="move(offer, -1)"
              [attr.aria-label]="'offers.moveUp' | translate"
            >
              <mat-icon>arrow_upward</mat-icon>
            </button>
            <button
              mat-button
              type="button"
              [disabled]="saving() === offer.id || !canMove(offer, 1)"
              (click)="move(offer, 1)"
              [attr.aria-label]="'offers.moveDown' | translate"
            >
              <mat-icon>arrow_downward</mat-icon>
            </button>
            @if (offer.decidedBy) {
              <span class="offer-decided">{{
                (offer.decidedBy === 'migration'
                  ? 'offers.decidedByMigration'
                  : 'offers.decidedBy'
                ) | translate: { who: offer.decidedBy }
              }}</span>
            }
          </div>
        </article>
      }
    </div>
  `,
  styles: `
    /* A fixed 16:9 box with the picture covering it: a tall upload is cropped, never stretching the row. */
    .offer-banner {
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: cover;
      border-radius: 8px;
    }

    .banner-hint {
      margin: 0;
      font-size: 0.8rem;
    }

    .hidden-input {
      display: none;
    }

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
  private readonly bannerInput = viewChild<ElementRef<HTMLInputElement>>('bannerInput');
  private readonly dialog = inject(MatDialog);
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

  // A date field is drawn by the browser, and it reads its format from the element's language where the browser honours
  // it. Chrome keeps its own UI language for this control, so the page language is the most a page can say.
  protected dateLanguage(): string {
    return this.languages.language();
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

  /** Which offer the hidden file input is choosing a picture for. */
  private bannerFor: HomeOfferRow | null = null;

  protected pickBanner(offer: HomeOfferRow): void {
    this.bannerFor = offer;
    this.bannerInput()?.nativeElement.click();
  }

  protected uploadBanner(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const offer = this.bannerFor;
    // The same file can be picked twice in a row, so the input is cleared before anything else.
    input.value = '';
    this.bannerFor = null;
    if (!file || !offer) {
      return;
    }

    // The API checks both as well; saying it here saves a round trip and tells the console before it waits.
    if (file.size > 2 * 1024 * 1024) {
      this.toast.error('offers.bannerTooBig');
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.toast.error('offers.bannerNotImage');
      return;
    }

    this.saving.set(offer.id);
    this.api.uploadOfferBanner(offer.id, file).subscribe({
      next: () => {
        this.saving.set(null);
        this.toast.success('offers.bannerSaved');
        void this.load();
      },
      error: () => this.saving.set(null),
    });
  }

  protected removeBanner(offer: HomeOfferRow): void {
    this.saving.set(offer.id);
    this.api.clearOfferBanner(offer.id).subscribe({
      next: () => {
        this.saving.set(null);
        this.toast.success('offers.bannerRemoved');
        void this.load();
      },
      error: () => this.saving.set(null),
    });
  }

  /** The reason comes first: the clinic reads it, so the console cannot hide an offer without saying why. */
  protected async hide(offer: HomeOfferRow): Promise<void> {
    const note = await firstValueFrom(
      this.dialog
        .open<OfferHideDialog, OfferHideData, string | null>(OfferHideDialog, {
          data: { title: this.title(offer), code: offer.code, platformOffer: offer.platformOffer },
          width: '480px',
        })
        .afterClosed(),
    );
    if (!note) {
      return;
    }

    await this.run(offer, this.api.hideOffer(offer.id, note), 'offers.hiddenSaved');
  }

  /** The list in the order the home screen will use, so a move always passes the neighbour on screen. */
  protected readonly ordered = computed(() =>
    [...this.offers()].sort(
      (a, b) => a.sortOrder - b.sortOrder || b.createdAt.localeCompare(a.createdAt),
    ),
  );

  protected canMove(offer: HomeOfferRow, direction: -1 | 1): boolean {
    const list = this.ordered();
    const index = list.findIndex((row) => row.id === offer.id);
    return direction < 0 ? index > 0 : index >= 0 && index < list.length - 1;
  }

  /**
   * Moves an offer past its neighbour by swapping their two positions, which is the only move that always works: two
   * offers can share a sort order, and then the swap has nothing to exchange, so the neighbour is pushed one step
   * instead.
   */
  protected async move(offer: HomeOfferRow, direction: -1 | 1): Promise<void> {
    const list = this.ordered();
    const index = list.findIndex((row) => row.id === offer.id);
    const neighbour = list[index + direction];
    if (!neighbour) {
      return;
    }

    this.saving.set(offer.id);
    try {
      if (neighbour.sortOrder === offer.sortOrder) {
        // Same order, so there is nothing to swap: the one that has to end up underneath is pushed one step down.
        // Moving up pushes the neighbour down and leaves this offer where it is; moving down pushes this offer.
        const pushed = direction < 0 ? neighbour : offer;
        await this.saveOrder(pushed, offer.sortOrder + 1);
      } else {
        const mine = offer.sortOrder;
        await this.saveOrder(offer, neighbour.sortOrder);
        await this.saveOrder(neighbour, mine);
      }
      this.toast.success('offers.orderSaved');
    } catch {
      // The interceptor has already said what went wrong.
    } finally {
      this.saving.set(null);
    }
  }

  private async saveOrder(offer: HomeOfferRow, sortOrder: number): Promise<void> {
    const saved = await new Promise<HomeOfferRow>((resolve, reject) =>
      this.api.orderOffer(offer.id, sortOrder).subscribe({ next: resolve, error: reject }),
    );
    this.offers.update((all) => all.map((row) => (row.id === saved.id ? saved : row)));
  }

  protected async savePeriod(offer: HomeOfferRow): Promise<void> {
    const draft = this.draftFor(offer);
    // The dates are the clinic's days, not UTC days: a window that starts on 1 January starts at midnight in Cairo, and
    // one that ends on 31 January includes all of the 31st there.
    const startsAt = draft.startsOn ? cairoDayBoundary(draft.startsOn, 'start') : null;
    const endsAt = draft.endsOn ? cairoDayBoundary(draft.endsOn, 'end') : null;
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
    return value ? cairoDate(value) : '';
  }
}

/** The clinic's zone. Egypt brings summer time back, so the offset is read per day rather than assumed. */
const CLINIC_ZONE = 'Africa/Cairo';

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: CLINIC_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** How far Cairo is from UTC at that instant, in milliseconds. */
function zoneOffsetMs(instant: Date): number {
  const parts = Object.fromEntries(
    partsFormat.formatToParts(instant).map((part) => [part.type, part.value]),
  );
  const asUtc = Date.UTC(
    Number(parts['year']),
    Number(parts['month']) - 1,
    Number(parts['day']),
    Number(parts['hour']),
    Number(parts['minute']),
    Number(parts['second']),
  );
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * The UTC instant at which `date` (yyyy-mm-dd) starts or ends in Cairo, as the API stores it. The offset is read at that
 * day and then once more at the answer, so the two sides of a summer-time change are both right.
 */
export function cairoDayBoundary(date: string, edge: 'start' | 'end'): string {
  const guess = new Date(`${date}T${edge === 'start' ? '00:00:00' : '23:59:59'}Z`);
  const first = guess.getTime() - zoneOffsetMs(guess);
  const corrected = guess.getTime() - zoneOffsetMs(new Date(first));
  return new Date(corrected).toISOString();
}

/** The Cairo day a stored instant falls on, for the two date fields. */
export function cairoDate(value: string): string {
  const parts = Object.fromEntries(
    partsFormat.formatToParts(new Date(value)).map((part) => [part.type, part.value]),
  );
  return `${parts['year']}-${parts['month']}-${parts['day']}`;
}
