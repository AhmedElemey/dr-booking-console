import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { ConsoleApi } from '../../core/api/console.api';
import { Clinic } from '../../core/api/models';
import { ToastService } from '../../core/http/toast.service';
import { LanguageService } from '../../core/i18n/language.service';
import { localized } from '../../core/i18n/localized';
import { ClinicCreateDialog } from './clinic-create-dialog';

/** The platform's clinics: one row each in the clinic's own table, with its switches and its audit trail behind it. */
@Component({
  selector: 'app-clinics-list',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressBarModule,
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

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (!loading() && clinics().length === 0) {
      <div class="empty">
        <mat-icon>local_hospital</mat-icon>
        <p>{{ 'clinics.empty' | translate }}</p>
      </div>
    }

    <div class="clinic-grid">
      @for (clinic of clinics(); track clinic.id) {
        <div class="clinic-card">
          <h2>{{ name(clinic) }}</h2>
          <p class="muted">{{ clinic.city }} · {{ clinic.region }} · {{ clinic.slug }}</p>
          <span class="status-chip" [class.off]="!clinic.isActive">
            {{ (clinic.isActive ? 'clinics.active' : 'clinics.suspended') | translate }}
          </span>
          <div class="actions">
            <a mat-button [routerLink]="['/clinics', clinic.id]">{{ 'clinics.features' | translate }}</a>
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
})
export class ClinicsList {
  private readonly api = inject(ConsoleApi);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly languages = inject(LanguageService);

  protected readonly clinics = signal<Clinic[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly pageSize = signal(20);
  protected readonly loading = signal(true);

  constructor() {
    void this.load();
  }

  protected name(clinic: Clinic): string {
    return localized(this.languages.language(), clinic.nameAr, clinic.nameEn);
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

  /** The paginator reports the page and the size together; both are the request's, so neither can be dropped. */
  protected turn(event: PageEvent): void {
    this.pageSize.set(event.pageSize);
    this.page.set(event.pageIndex + 1);
    void this.load();
  }

  protected async setActive(clinic: Clinic, active: boolean): Promise<void> {
    const updated = await firstValueFrom(
      active ? this.api.activate(clinic.id) : this.api.suspend(clinic.id),
    );
    this.clinics.update((list) => list.map((c) => (c.id === updated.id ? updated : c)));
    this.toast.success(active ? 'clinics.activateToast' : 'clinics.suspendToast');
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const page = await firstValueFrom(this.api.clinics(this.page(), this.pageSize()));
      this.clinics.set(page.items);
      this.total.set(page.totalCount);
    } catch (error) {
      this.toast.error(error);
    } finally {
      this.loading.set(false);
    }
  }
}
