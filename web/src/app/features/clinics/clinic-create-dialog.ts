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
import { Clinic, ClinicDraft, PlaceCity, Places } from '../../core/api/models';
import { normalizeClinicPhone } from '../../core/format/phone';
import { isValidClinicSlug } from '../../core/format/slug';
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
        <!-- The place comes from the platform's own list, governorate then city, and both are required (item 13): the
             form can no longer save a clinic in a town the platform does not have, and a city the console added shows
             up here at once. -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.region' | translate }}</mat-label>
          <mat-select
            [(ngModel)]="draft.governorateId"
            name="governorateId"
            (ngModelChange)="governorateChanged()"
          >
            @for (governorate of governorates(); track governorate.id) {
              <mat-option [value]="governorate.id">
                {{ governorate.nameEn }} · {{ governorate.nameAr }}
              </mat-option>
            }
          </mat-select>
          <mat-hint>{{ 'clinics.regionHint' | translate }}</mat-hint>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.city' | translate }}</mat-label>
          <mat-select [(ngModel)]="draft.cityId" name="cityId" [disabled]="!draft.governorateId">
            @for (city of cities(); track city.id) {
              <mat-option [value]="city.id">{{ city.nameEn }} · {{ city.nameAr }}</mat-option>
            }
          </mat-select>
          <mat-hint>{{ 'clinics.cityHint' | translate }}</mat-hint>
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
          @if (phoneError(); as key) {
            <mat-hint class="field-error" role="alert">{{ key | translate }}</mat-hint>
          }
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.slug' | translate }}</mat-label>
          <input matInput dir="ltr" [(ngModel)]="draft.slug" name="slug" />
          <!-- One hint per field: Material refuses a second one, and a refused slug is the line that matters. -->
          @if (slugError(); as key) {
            <mat-hint class="field-error" role="alert">{{ key | translate }}</mat-hint>
          } @else {
            <mat-hint>{{ 'validation.slug' | translate }}</mat-hint>
          }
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
    .field-error {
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
    governorateId: '',
    cityId: '',
    phone: this.clinic?.phone ?? '',
    slug: this.clinic?.slug ?? '',
  };
  protected busy = false;
  private readonly placeList = signal<Places>({ governorates: [] });
  protected readonly referenceFailed = signal(false);
  protected readonly governorates = computed(() => this.placeList().governorates);

  constructor() {
    // The list is what the API accepts; without it the selects are empty and Save stays disabled.
    this.api.places().subscribe({
      next: (places) => {
        this.placeList.set(places);
        this.preselect();
      },
      // Without the list there is nothing to choose, and Save stays disabled: say so instead of an empty select.
      error: () => this.referenceFailed.set(true),
    });
  }

  /** The cities of the governorate the supervisor picked; the city select is empty until they pick one. */
  protected cities(): PlaceCity[] {
    return this.governorates().find((governorate) => governorate.id === this.draft.governorateId)?.cities ?? [];
  }

  /** A different governorate drops a city that does not belong to it. */
  protected governorateChanged(): void {
    if (!this.cities().some((city) => city.id === this.draft.cityId)) this.draft.cityId = '';
  }

  /** An edit opens on the place the clinic already sits in, matched by name for a clinic placed before the list existed. */
  private preselect(): void {
    if (this.draft.governorateId && this.draft.cityId) return;
    const governorate = this.governorates().find((one) => one.nameEn === this.clinic?.region);
    const city = governorate?.cities.find((one) => one.nameEn === this.clinic?.city);
    this.draft.governorateId = governorate?.id ?? '';
    this.draft.cityId = city?.id ?? '';
  }

  /**
   * The line the clinic is reached on, checked before submit: the API takes an Egyptian mobile or landline and refuses
   * anything else, and "123" used to travel all the way there and come back as a toast (item 12).
   */
  protected phoneError(): string | null {
    const value = this.draft.phone.trim();
    // An empty field is the required-field case, not a wrong format: Save is already disabled for it.
    if (!value) {
      return null;
    }
    return normalizeClinicPhone(value) ? null : 'errors.INVALID_CLINIC_PHONE';
  }

  /**
   * The short link typed for the clinic, checked before submit: the API sanitizes a typed slug into shape, so a slug it
   * had to change is a link the supervisor did not choose. Empty stays allowed - the server derives one from the name.
   */
  protected slugError(): string | null {
    const value = this.draft.slug.trim();
    if (!value) {
      return null;
    }
    return isValidClinicSlug(value) ? null : 'validation.slug';
  }

  /** The fields the API refuses to do without; the slug is optional and the server derives one from the name. */
  protected complete(): boolean {
    const d = this.draft;
    return (
      [d.nameAr, d.nameEn, d.addressAr, d.addressEn, d.phone].every((value) => value.trim().length > 0) &&
      Boolean(d.governorateId) &&
      Boolean(d.cityId) &&
      !this.phoneError() &&
      !this.slugError()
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
    const governorate = this.governorates().find((one) => one.id === d.governorateId);
    const city = governorate?.cities.find((one) => one.id === d.cityId);
    return {
      nameAr: d.nameAr.trim(),
      nameEn: d.nameEn.trim(),
      addressAr: d.addressAr.trim(),
      addressEn: d.addressEn.trim(),
      // The ids are what the server stores; the two names travel with them so the clinic's own display copy stays in
      // step for anything that still reads the text columns.
      governorateId: d.governorateId || null,
      cityId: d.cityId || null,
      city: city?.nameEn ?? '',
      region: governorate?.nameEn ?? null,
      // The number as the API stores it: the check above already accepts Arabic digits and dots, and the server does
      // not convert them, so a number typed as «٠٢٢١٢٣٤٥٦٧» or «02.2123.4567» travels as E.164. A number that does
      // not normalize never reaches here (complete() is false), so the fallback only keeps the old behaviour.
      phone: normalizeClinicPhone(d.phone) ?? d.phone.trim(),
      // An edit carries the clinic's own zone and place: sending the platform default and two nulls here used to
      // move a clinic out of its own zone and take it off the map, because the form only edits the words.
      timezone: this.clinic?.timezone ?? 'Africa/Cairo',
      slug: d.slug.trim() || null,
      latitude: this.clinic?.latitude ?? null,
      longitude: this.clinic?.longitude ?? null,
    };
  }
}
