import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { ConsoleApi } from '../../core/api/console.api';
import { Clinic, ClinicDraft, ClinicReference } from '../../core/api/models';
import { ToastService } from '../../core/http/toast.service';

/**
 * A clinic is a row in the platform's own table, not a provisioning run: the wizard that used to live here is gone, so
 * this is the plain form that creates one. It asks for what the API needs and nothing else - no repositories, no keys,
 * no branding. The city and the region are checked against the platform's list on the server, and the answer's message
 * names the accepted values, so a typo is refused with a readable reason.
 */
@Component({
  selector: 'app-clinic-create-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
  ],
  template: `
    <h2 mat-dialog-title>{{ titleKey | translate }}</h2>
    <mat-dialog-content>
      <p class="muted">{{ 'clinics.createHint' | translate }}</p>
      @if (referenceFailed()) {
        <p class="reference-error" role="alert">{{ 'clinics.referenceUnavailable' | translate }}</p>
      }

      <p class="muted">
        {{ (clinic ? 'clinics.editHint' : 'clinics.createHint') | translate }}
      </p>
      <div class="grid">
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.nameAr' | translate }}</mat-label>
          <input matInput dir="rtl" [(ngModel)]="draft.nameAr" name="nameAr" />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.nameEn' | translate }}</mat-label>
          <input matInput dir="ltr" [(ngModel)]="draft.nameEn" name="nameEn" />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.addressAr' | translate }}</mat-label>
          <input matInput dir="rtl" [(ngModel)]="draft.addressAr" name="addressAr" />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.addressEn' | translate }}</mat-label>
          <input matInput dir="ltr" [(ngModel)]="draft.addressEn" name="addressEn" />
        </mat-form-field>
        <!-- The API only accepts a city on its own list, so the form offers that list instead of asking for a guess
             (QA C-02). The governorate follows the city and can still be changed. -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.city' | translate }}</mat-label>
          <mat-select [(ngModel)]="draft.city" name="city" (ngModelChange)="cityChanged($event)">
            @for (city of cities(); track city.name) {
              <mat-option [value]="city.name">{{ city.name }}</mat-option>
            }
          </mat-select>
          <mat-hint>{{ 'clinics.cityHint' | translate }}</mat-hint>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.region' | translate }}</mat-label>
          <mat-select [(ngModel)]="draft.region" name="region">
            @for (region of regions(); track region) {
              <mat-option [value]="region">{{ region }}</mat-option>
            }
          </mat-select>
          <mat-hint>{{ 'clinics.regionHint' | translate }}</mat-hint>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.phone' | translate }}</mat-label>
          <input
            matInput
            dir="ltr"
            [(ngModel)]="draft.phone"
            name="phone"
            placeholder="+201000000000"
          />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.slug' | translate }}</mat-label>
          <input matInput dir="ltr" [(ngModel)]="draft.slug" name="slug" />
          <mat-hint>{{ 'validation.slug' | translate }}</mat-hint>
        </mat-form-field>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="close()">{{ 'common.cancel' | translate }}</button>
      <button mat-flat-button type="button" [disabled]="busy || !complete()" (click)="save()">
        {{ (clinic ? 'clinics.save' : 'clinics.create') | translate }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    /* Two columns when there is room, one when there is not: a fixed minimum wider than the dialog pushed the
       fields sideways and left an inner horizontal scrollbar at 1280px. */
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
      gap: 8px 16px;
    }
    .grid mat-form-field {
      inline-size: 100%;
      min-inline-size: 0;
    }
    .reference-error {
      margin: 0 0 8px;
      color: var(--mat-sys-error);
    }

    mat-dialog-content {
      inline-size: min(720px, 92vw);
      max-inline-size: 100%;
      box-sizing: border-box;
    }
  `,
})
export class ClinicCreateDialog {
  private readonly api = inject(ConsoleApi);
  private readonly toast = inject(ToastService);
  private readonly dialogRef = inject(MatDialogRef<ClinicCreateDialog, Clinic | null>);
  /** Given a clinic, the same form corrects that clinic's row instead of creating one (QA C-19). */
  protected readonly clinic = inject<{ clinic?: Clinic } | null>(MAT_DIALOG_DATA, {
    optional: true,
  })?.clinic;

  /** Short enough to stay on one line in the template: a wrapped interpolation renders a space before the title. */
  protected readonly titleKey = this.clinic ? 'clinics.editTitle' : 'clinics.createTitle';

  protected draft = {
    nameAr: this.clinic?.nameAr ?? '',
    nameEn: this.clinic?.nameEn ?? '',
    addressAr: this.clinic?.addressAr ?? '',
    addressEn: this.clinic?.addressEn ?? '',
    city: this.clinic?.city ?? '',
    region: this.clinic?.region ?? '',
    phone: this.clinic?.phone ?? '',
    slug: this.clinic?.slug ?? '',
  };
  protected busy = false;
  private readonly reference = signal<ClinicReference>({ cities: [], regions: [] });
  protected readonly referenceFailed = signal(false);
  protected readonly cities = computed(() => this.reference().cities);
  protected readonly regions = computed(() => this.reference().regions);

  constructor() {
    // The list is what the API accepts; without it the selects are empty and Save stays disabled.
    this.api.clinicReference().subscribe({
      next: (reference) => this.reference.set(reference),
      // Without the list there is nothing to choose, and Save stays disabled: say so instead of an empty select.
      error: () => this.referenceFailed.set(true),
    });
  }

  /** A city decides its governorate unless the supervisor picks another one. */
  protected cityChanged(city: string): void {
    const match = this.cities().find((c) => c.name === city);
    if (match) this.draft.region = match.region;
  }

  /** The fields the API refuses to do without; the slug is optional and the server derives one from the name. */
  protected complete(): boolean {
    const d = this.draft;
    return [d.nameAr, d.nameEn, d.addressAr, d.addressEn, d.city, d.phone].every(
      (value) => value.trim().length > 0,
    );
  }

  protected close(): void {
    this.dialogRef.close(null);
  }

  protected async save(): Promise<void> {
    if (this.busy || !this.complete()) return;
    this.busy = true;
    try {
      const saved = this.clinic
        ? await firstValueFrom(this.api.updateClinic(this.clinic.id, this.payload()))
        : await firstValueFrom(this.api.createClinic(this.payload()));
      this.toast.success(this.clinic ? 'clinics.updatedToast' : 'clinics.createdToast');
      this.dialogRef.close(saved);
    } catch (error) {
      // The API's own message names the accepted cities or the field to fix; the toast shows it.
      this.toast.error(error);
    } finally {
      this.busy = false;
    }
  }

  private payload(): ClinicDraft {
    const d = this.draft;
    return {
      nameAr: d.nameAr.trim(),
      nameEn: d.nameEn.trim(),
      addressAr: d.addressAr.trim(),
      addressEn: d.addressEn.trim(),
      city: d.city.trim(),
      region: d.region.trim() || null,
      phone: d.phone.trim(),
      // An edit carries the clinic's own zone and place: sending the platform default and two nulls here used to
      // move a clinic out of its own zone and take it off the map, because the form only edits the words.
      timezone: this.clinic?.timezone ?? 'Africa/Cairo',
      slug: d.slug.trim() || null,
      latitude: this.clinic?.latitude ?? null,
      longitude: this.clinic?.longitude ?? null,
    };
  }
}
