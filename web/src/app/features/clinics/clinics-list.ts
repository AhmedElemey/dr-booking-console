import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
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
import { Clinic, ClinicSubscription } from '../../core/api/models';
import { ToastService } from '../../core/http/toast.service';
import { ConfirmData, ConfirmDialog } from '../../shared/confirm-dialog';
import { LanguageService } from '../../core/i18n/language.service';
import { localized } from '../../core/i18n/localized';
import { ClinicCreateDialog } from './clinic-create-dialog';

/** The platform's clinics: one row each in the clinic's own table, with its switches and its audit trail behind it. */
@Component({
  selector: 'app-clinics-list',
  imports: [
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
        <h1>{{ 'clinics.title' | translate }}</h1>
        <p class="muted">{{ 'clinics.subtitle' | translate }}</p>
      </div>
      <button mat-flat-button type="button" (click)="create()">
        <mat-icon>add</mat-icon>{{ 'clinics.new' | translate }}
      </button>
    </div>

    @if (due().length > 0) {
      <section class="due-card">
        <h2>{{ 'subscription.dueTitle' | translate }}</h2>
        <p class="muted">{{ 'subscription.dueHint' | translate }}</p>
        <ul class="due-list">
          @for (row of due(); track row.id) {
            <li>
              <a [routerLink]="['/clinics', row.clinicId]">{{ dueName(row) }}</a>
              <span class="muted">{{ row.planName }}</span>
              <span class="ltr-text">{{ money(row.amountEgp) }} {{ 'common.egp' | translate }}</span>
              <span class="muted">{{ 'subscription.renewsOn' | translate }} {{ row.renewsOn }}</span>
            </li>
          }
        </ul>
      </section>
    }

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (!loading() && clinics().length === 0) {
      <div class="empty">
        <mat-icon>local_hospital</mat-icon>
        <!-- A search that found nothing is not an empty platform: only the second message asks for a new clinic. -->
        <p>{{ (narrowed() ? 'clinics.emptyNoMatch' : 'clinics.empty') | translate }}</p>
      </div>
    }

    <!-- QA C-20: the list answered every clinic and nothing else, so finding one or seeing which were suspended meant
         scrolling. -->
    <div class="filters">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'clinics.search' | translate }}</mat-label>
        <input
          matInput
          [ngModel]="search()"
          (ngModelChange)="searchChanged($event)"
          name="search"
        />
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'clinics.state' | translate }}</mat-label>
        <mat-select [ngModel]="state()" (ngModelChange)="stateChanged($event)" name="state">
          <mat-option value="all">{{ 'clinics.stateAll' | translate }}</mat-option>
          <mat-option value="active">{{ 'clinics.active' | translate }}</mat-option>
          <mat-option value="suspended">{{ 'clinics.suspended' | translate }}</mat-option>
        </mat-select>
      </mat-form-field>
    </div>

    <div class="clinic-grid">
      @for (clinic of clinics(); track clinic.id) {
        <div class="clinic-card tile">
          <h2>{{ name(clinic) }}</h2>
          <p class="muted">{{ clinic.city }} · {{ clinic.region }} · {{ clinic.slug }}</p>
          <span class="status-chip" [class.off]="!clinic.isActive">
            {{ (clinic.isActive ? 'clinics.active' : 'clinics.suspended') | translate }}
          </span>
          <div class="actions">
            <a mat-button [routerLink]="['/clinics', clinic.id]">{{
              'clinics.features' | translate
            }}</a>
            <button mat-button type="button" (click)="edit(clinic)">
              {{ 'clinics.edit' | translate }}
            </button>
            @if (clinic.isActive) {
              <button mat-button type="button" (click)="setActive(clinic, false)">
                {{ 'clinics.suspend' | translate }}
              </button>
            } @else {
              <button mat-button type="button" (click)="setActive(clinic, true)">
                {{ 'clinics.activate' | translate }}
              </button>
            }
          </div>
        </div>
      }
    </div>

    <mat-paginator
      [length]="total()"
      [pageSize]="pageSize()"
      [pageIndex]="page() - 1"
      [pageSizeOptions]="[20, 50, 100]"
      (page)="turn($event)"
      [attr.aria-label]="'clinics.title' | translate"
    />
  `,
  styles: `
    // QA C-04 and C-05: the shared card is three columns, so on a narrow screen the name and the city line were
    // squeezed into ~90px and broke word by word, and in Arabic the name sat on top of the city line. The list card
    // is its own layout: the name and the status chip on the first row, the city/governorate/slug line on the
    // second, the actions on the third, and every part wraps inside the width it is given.
    .clinic-card.tile {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: start;
      gap: 6px 12px;
    }

    .clinic-card.tile > h2 {
      grid-column: 1;
      grid-row: 1;
      margin: 0;
      font-size: 16px;
      overflow-wrap: anywhere;
    }

    .clinic-card.tile > .status-chip {
      grid-column: 2;
      grid-row: 1;
    }

    .clinic-card.tile > .muted {
      grid-column: 1 / -1;
      grid-row: 2;
      margin: 0;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }

    .clinic-card.tile > .actions {
      grid-column: 1 / -1;
      grid-row: 3;
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    // One card per row on a phone, so a card is as wide as the screen instead of overflowing it.
    @media (max-width: 600px) {
      .clinic-grid {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class ClinicsList implements OnDestroy {
  /** How long the search box waits after the last key before asking the API. */
  private static readonly searchDebounceMs = 300;

  private readonly api = inject(ConsoleApi);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly languages = inject(LanguageService);

  protected readonly clinics = signal<Clinic[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly pageSize = signal(20);
  protected readonly loading = signal(true);
  protected readonly search = signal('');
  protected readonly state = signal<'all' | 'active' | 'suspended'>('all');
  /** Whether a search term or a state filter is narrowing the list. */
  protected readonly narrowed = computed(
    () => this.search().trim() !== '' || this.state() !== 'all',
  );
  /** The pending search request, and the number of the newest one, so an old answer is recognised as old. */
  private searchTimer?: ReturnType<typeof setTimeout>;
  private loadSequence = 0;

  /** What the platform is owed now: the active plans whose renewal day has arrived (F12.3, Dec 22, 2026). */
  protected readonly due = signal<ClinicSubscription[]>([]);

  constructor() {
    void this.load();
    void this.loadDue();
  }

  /**
   * The renewals due, read once beside the list. It is its own call and its own failure: a platform with no plan set up
   * answers an empty list, and a failed read leaves the section out rather than blanking the clinics.
   */
  private async loadDue(): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.subscriptionsDue());
      this.due.set(page.items);
    } catch {
      this.due.set([]);
    }
  }

  /** Two decimals, the way every money figure on this console is printed. */
  protected money(value: number): string {
    return (Math.round((value + Number.EPSILON) * 100) / 100).toFixed(2);
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
  }

  protected name(clinic: Clinic): string {
    return localized(this.languages.language(), clinic.nameAr, clinic.nameEn);
  }

  /** The clinic's name in the language the console is in, for a due row that carries both. */
  protected dueName(row: ClinicSubscription): string {
    return localized(this.languages.language(), row.clinicNameAr, row.clinicNameEn);
  }

  /** The wizard that used to create clinics is gone, so this is the form that replaces it. */
  protected async create(): Promise<void> {
    const created = await firstValueFrom(
      this.dialog.open<ClinicCreateDialog, void, Clinic | null>(ClinicCreateDialog).afterClosed(),
    );
    if (created) {
      this.page.set(1);
      await this.load();
    }
  }

  /** Correcting a clinic's own row, which the console had no way to do at all (QA C-19). */
  protected async edit(clinic: Clinic): Promise<void> {
    const saved = await firstValueFrom(
      this.dialog
        .open<ClinicCreateDialog, { clinic: Clinic }, Clinic | null>(ClinicCreateDialog, {
          data: { clinic },
        })
        .afterClosed(),
    );
    if (saved) {
      this.clinics.update((list) => list.map((c) => (c.id === saved.id ? saved : c)));
    }
  }

  /**
   * Typing a term asks for the first page of that search, not the page the supervisor happened to be on. The request
   * waits for a third of a second of quiet first: a supervisor types faster than a round trip, and every key used to
   * be its own request.
   */
  protected searchChanged(term: string): void {
    this.search.set(term);
    this.page.set(1);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.load(), ClinicsList.searchDebounceMs);
  }

  protected stateChanged(state: 'all' | 'active' | 'suspended'): void {
    this.state.set(state);
    this.page.set(1);
    void this.load();
  }

  /** The paginator reports the page and the size together; both are the request's, so neither can be dropped. */
  protected turn(event: PageEvent): void {
    this.pageSize.set(event.pageSize);
    this.page.set(event.pageIndex + 1);
    void this.load();
  }

  /**
   * Suspending takes a whole clinic's booking and dashboard off the platform, so it asks first (QA C-15); the console
   * already asked before replacing an authenticator, and this is the heavier change of the two.
   */
  protected async setActive(clinic: Clinic, active: boolean): Promise<void> {
    if (!active) {
      const data: ConfirmData = {
        titleKey: 'clinics.suspendTitle',
        messageKey: 'clinics.suspendMessage',
        confirmKey: 'clinics.suspend',
        params: { name: this.name(clinic) },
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
        active ? this.api.activate(clinic.id) : this.api.suspend(clinic.id),
      );
      this.clinics.update((list) => list.map((c) => (c.id === updated.id ? updated : c)));
      this.toast.success(active ? 'clinics.activateToast' : 'clinics.suspendToast');
    } catch (error) {
      this.toast.error(error);
    }
  }

  private async load(): Promise<void> {
    // A load that is already going supersedes the one waiting on the search box.
    clearTimeout(this.searchTimer);
    const generation = ++this.loadSequence;
    this.loading.set(true);
    try {
      const state = this.state();
      const page = await firstValueFrom(
        this.api.clinics(this.page(), this.pageSize(), {
          search: this.search().trim() || undefined,
          active: state === 'all' ? null : state === 'active',
        }),
      );
      // A slower answer to an older question must not overwrite the list a newer one already set.
      if (generation !== this.loadSequence) return;
      this.clinics.set(page.items);
      this.total.set(page.totalCount);
    } catch (error) {
      if (generation !== this.loadSequence) return;
      this.toast.error(error);
    } finally {
      if (generation === this.loadSequence) this.loading.set(false);
    }
  }
}
