import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { ConsoleApi } from '../../core/api/console.api';
import { AuditEntry, Clinic, ClinicFeatures, FeatureDefinition } from '../../core/api/models';
import { ToastService } from '../../core/http/toast.service';
import { LanguageService } from '../../core/i18n/language.service';
import { localized } from '../../core/i18n/localized';

/**
 * One clinic: its switches and its audit trail. There is nothing to provision here, because a clinic is a row in the
 * clinic's own table and its switches are rows next to it.
 */
@Component({
  selector: 'app-clinic-page',
  imports: [
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    RouterLink,
    TranslatePipe,
  ],
  template: `
    <div class="page-head">
      <div>
        <a mat-button routerLink="/clinics"><mat-icon>arrow_back</mat-icon>{{ 'common.back' | translate }}</a>
        <h1>{{ clinic() ? name(clinic()!) : ('clinics.features' | translate) }}</h1>
        <p class="muted">{{ 'clinic.switchesHint' | translate }}</p>
      </div>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (features(); as current) {
      <section class="clinic-card">
        <h2>{{ 'clinic.deposit' | translate }}</h2>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'clinic.depositAmount' | translate }}</mat-label>
          <input matInput type="number" min="0" step="1" [(ngModel)]="deposit" name="deposit" />
        </mat-form-field>
        <button mat-flat-button type="button" (click)="saveDeposit()">
          {{ 'common.save' | translate }}
        </button>
      </section>

      @for (group of groups(); track group.name) {
        <section class="clinic-card">
          <h2>{{ ('groups.' + group.name) | translate }}</h2>
          @for (feature of group.features; track feature.key) {
            <div class="feature-row">
              <div>
                <strong>{{ featureName(feature) }}</strong>
                <p class="muted">{{ featureDescription(feature) }}</p>
                <span class="status-chip" [class.off]="!valueOf(feature.key).effective">
                  {{ (valueOf(feature.key).effective ? 'clinic.on' : 'clinic.off') | translate }}
                  @if (valueOf(feature.key).hasOverride) {
                    · {{ 'clinic.overridden' | translate }}
                  }
                </span>
              </div>
              <div class="actions">
                <button mat-button type="button" (click)="setOverride(feature.key, true)">
                  {{ 'clinic.enable' | translate }}
                </button>
                <button mat-button type="button" (click)="setOverride(feature.key, false)">
                  {{ 'clinic.disable' | translate }}
                </button>
                <button mat-button type="button" (click)="setOverride(feature.key, null)">
                  {{ 'clinic.useDefault' | translate }}
                </button>
              </div>
            </div>
          }
        </section>
      }
    }

    <section class="clinic-card">
      <h2>{{ 'clinic.audit' | translate }}</h2>
      @if (audit().length === 0) {
        <p class="muted">{{ 'clinic.auditEmpty' | translate }}</p>
      }
      <ul class="audit-list">
        @for (entry of audit(); track entry.id) {
          <li>
            <span class="muted">{{ entry.at | date: 'short' }}</span>
            <strong>{{ entry.action }}</strong>
            <span class="muted">{{ entry.actor }}</span>
          </li>
        }
      </ul>
    </section>
  `,
})
export class ClinicPage {
  private readonly api = inject(ConsoleApi);
  private readonly toast = inject(ToastService);
  private readonly languages = inject(LanguageService);

  readonly id = input.required<string>();

  protected readonly clinic = signal<Clinic | null>(null);
  protected readonly catalog = signal<FeatureDefinition[]>([]);
  protected readonly features = signal<ClinicFeatures | null>(null);
  protected readonly audit = signal<AuditEntry[]>([]);
  protected readonly loading = signal(true);
  protected deposit: number | null = null;

  protected readonly groups = computed(() => {
    const groups = new Map<string, FeatureDefinition[]>();
    for (const feature of this.catalog()) {
      if (!feature.available) continue;
      const list = groups.get(feature.group) ?? [];
      list.push(feature);
      groups.set(feature.group, list);
    }
    return [...groups.entries()].map(([name, features]) => ({ name, features }));
  });

  constructor() {
    void this.load();
  }

  protected name(clinic: Clinic): string {
    return localized(this.languages.language(), clinic.nameAr, clinic.nameEn);
  }

  protected featureName(feature: FeatureDefinition): string {
    return localized(this.languages.language(), feature.nameAr, feature.nameEn);
  }

  protected featureDescription(feature: FeatureDefinition): string {
    return localized(this.languages.language(), feature.descriptionAr, feature.descriptionEn);
  }

  protected valueOf(key: string): { effective: boolean; hasOverride: boolean } {
    return this.features()?.features[key] ?? { effective: false, hasOverride: false };
  }

  protected async setOverride(key: string, value: boolean | null): Promise<void> {
    await this.save({ features: { [key]: value } });
  }

  protected async saveDeposit(): Promise<void> {
    const amount = this.deposit;
    await this.save(
      amount === null || amount === undefined
        ? { clearDepositAmountEgp: true }
        : { depositAmountEgp: amount },
    );
  }

  private async save(update: Parameters<ConsoleApi['updateFeatures']>[1]): Promise<void> {
    try {
      const updated = await firstValueFrom(this.api.updateFeatures(this.id(), update));
      this.features.set(updated);
      this.deposit = updated.depositAmountEgp;
      this.toast.success('common.saved');
      this.audit.set((await firstValueFrom(this.api.audit(this.id(), 1))).items);
    } catch (error) {
      this.toast.error(error);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const [catalog, features, audit, clinics] = await Promise.all([
        firstValueFrom(this.api.catalog()),
        firstValueFrom(this.api.features(this.id())),
        firstValueFrom(this.api.audit(this.id(), 1)),
        firstValueFrom(this.api.clinics(1, 100)),
      ]);
      this.catalog.set(catalog);
      this.features.set(features);
      this.deposit = features.depositAmountEgp;
      this.audit.set(audit.items);
      this.clinic.set(clinics.items.find((c) => c.id === this.id()) ?? null);
    } catch (error) {
      this.toast.error(error);
    } finally {
      this.loading.set(false);
    }
  }
}
