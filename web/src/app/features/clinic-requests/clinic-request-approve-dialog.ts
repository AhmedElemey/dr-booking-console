import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { ConsoleApi } from '../../core/api/console.api';
import {
  ClinicDraft,
  ClinicSignupApproval,
  ClinicSignupApprovalResult,
  ClinicSignupRequest,
  PlaceCity,
  Places,
} from '../../core/api/models';
import { normalizeClinicPhone, toAsciiDigits } from '../../core/format/phone';
import { isValidClinicSlug } from '../../core/format/slug';
import { ToastService } from '../../core/http/toast.service';
import { LanguageService } from '../../core/i18n/language.service';
import { localized } from '../../core/i18n/localized';

/**
 * Approving a «register your clinic» request (CS2). The clinic's own fields arrive from the request and the admin adds
 * the address, because the doctor did not give one. Approval creates the clinic unpublished and its owner doctor: the
 * doctor publishes himself from the dashboard when his data and his hours are done, so this dialog has no publishing
 * switch at all.
 *
 * A number that already belongs to a patient account is the one case with a rule of its own (the owner's decision of
 * 28 Dec): the admin calls the number, and the approval is refused by the API unless that call is confirmed here.
 */
@Component({
  selector: 'app-clinic-request-approve-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'clinicRequests.approveTitle' | translate }}</h2>
    <mat-dialog-content>
      @if (request.phoneHasPatientAccount) {
        <div class="patient-account" role="alert">
          <mat-icon>info</mat-icon>
          <div>
            <strong>{{ 'clinicRequests.patientAccount' | translate }}</strong>
            <p class="muted">{{ 'clinicRequests.patientAccountHint' | translate }}</p>
          </div>
        </div>
      }

      <p class="muted">{{ 'clinicRequests.approveHint' | translate }}</p>

      @if (referenceFailed()) {
        <div class="reference-error" role="alert">
          <span>{{ 'clinicRequests.placesUnavailable' | translate }}</span>
          <button
            mat-button
            type="button"
            [disabled]="placesLoading()"
            (click)="retryPlaces()"
          >
            {{ 'clinicRequests.retryPlaces' | translate }}
          </button>
        </div>
      }

      <div class="grid">
        <!-- The doctor's own name, in both languages: the form he sent may carry one typed name for both, and the
             English one is what his link is built from. -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinicRequests.doctorNameAr' | translate }}</mat-label>
          <input matInput dir="rtl" [(ngModel)]="draft.doctorNameAr" name="doctorNameAr" />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinicRequests.doctorNameEn' | translate }}</mat-label>
          <input matInput dir="ltr" [(ngModel)]="draft.doctorNameEn" name="doctorNameEn" />
          @if (doctorNameEnNeedsEntry && !draft.doctorNameEn.trim()) {
            <mat-hint>{{ 'clinicRequests.typeEnglishName' | translate: { name: request.doctorNameAr } }}</mat-hint>
          } @else if (doctorNameEnError(); as key) {
            <mat-hint class="field-error" role="alert">{{ key | translate }}</mat-hint>
          } @else if (doctorNameEnNeedsEntry) {
            <mat-hint>{{ 'clinicRequests.arabicReference' | translate: { name: request.doctorNameAr } }}</mat-hint>
          }
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.nameAr' | translate }}</mat-label>
          <input matInput dir="rtl" [(ngModel)]="draft.nameAr" name="nameAr" />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.nameEn' | translate }}</mat-label>
          <input matInput dir="ltr" [(ngModel)]="draft.nameEn" name="nameEn" />
          @if (clinicNameEnNeedsEntry && !draft.nameEn.trim()) {
            <mat-hint>{{ 'clinicRequests.typeEnglishName' | translate: { name: request.clinicNameAr } }}</mat-hint>
          } @else if (clinicNameEnError(); as key) {
            <mat-hint class="field-error" role="alert">{{ key | translate }}</mat-hint>
          } @else if (clinicNameEnNeedsEntry) {
            <mat-hint>{{ 'clinicRequests.arabicReference' | translate: { name: request.clinicNameAr } }}</mat-hint>
          }
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.addressAr' | translate }}</mat-label>
          <input matInput dir="rtl" [(ngModel)]="draft.addressAr" name="addressAr" />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.addressEn' | translate }}</mat-label>
          <input matInput dir="ltr" [(ngModel)]="draft.addressEn" name="addressEn" />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.region' | translate }}</mat-label>
          <mat-select
            [(ngModel)]="draft.governorateId"
            name="governorateId"
            [disabled]="placesLoading() || referenceFailed()"
            (ngModelChange)="governorateChanged()"
          >
            @for (governorate of governorates(); track governorate.id) {
              <mat-option [value]="governorate.id">
                {{ governorate.nameEn }} · {{ governorate.nameAr }}
              </mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.city' | translate }}</mat-label>
          <mat-select
            [(ngModel)]="draft.cityId"
            name="cityId"
            [disabled]="!draft.governorateId || placesLoading() || referenceFailed()"
          >
            @for (city of cities(); track city.id) {
              <mat-option [value]="city.id">{{ city.nameEn }} · {{ city.nameAr }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.phone' | translate }}</mat-label>
          <input matInput dir="ltr" [(ngModel)]="draft.phone" name="phone" placeholder="+201000000000" />
          @if (phoneError(); as key) {
            <mat-hint class="field-error" role="alert">{{ key | translate }}</mat-hint>
          }
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'clinics.slug' | translate }}</mat-label>
          <input matInput dir="ltr" [(ngModel)]="draft.slug" name="slug" />
          @if (slugError(); as key) {
            <mat-hint class="field-error" role="alert">{{ key | translate }}</mat-hint>
          } @else {
            <mat-hint>{{ 'validation.slug' | translate }}</mat-hint>
          }
        </mat-form-field>
      </div>

      <p class="doctor-line">
        {{ 'clinicRequests.doctorLine' | translate: { doctor: doctorName(), specialty: specialtyName() } }}
      </p>

      <!-- The number the doctor typed on the form. The API stores it as digits only, so an Arabic-Indic number is
           shown converted, and a number that is not 3 to 20 digits keeps the approval shut. -->
      <p class="syndicate-line">
        {{ 'clinicRequests.syndicate' | translate: { number: syndicateNumber() } }}
      </p>
      @if (syndicateError(); as key) {
        <p class="field-error" role="alert">{{ key | translate }}</p>
      }

      @if (request.phoneHasPatientAccount) {
        <mat-checkbox
          [ngModel]="callConfirmed()"
          (ngModelChange)="callConfirmed.set($event)"
          name="callConfirmed"
        >
          {{ 'clinicRequests.callConfirmed' | translate }}
        </mat-checkbox>
        @if (!callConfirmed()) {
          <p class="muted call-required">{{ 'clinicRequests.callRequired' | translate }}</p>
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="close()">{{ 'common.cancel' | translate }}</button>
      <button mat-flat-button type="button" [disabled]="busy || !complete()" (click)="save()">
        {{ 'clinicRequests.confirm' | translate }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
      gap: 8px 16px;
    }
    .grid mat-form-field {
      inline-size: 100%;
      min-inline-size: 0;
    }
    .reference-error,
    .field-error {
      color: var(--mat-sys-error);
    }
    .reference-error {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-block: 8px;
    }
    .patient-account {
      display: flex;
      gap: 8px;
      align-items: flex-start;
      padding: 12px;
      border-radius: 8px;
      background: #fff1d6;
      margin-block-end: 8px;
    }
    .patient-account p {
      margin: 4px 0 0;
    }
    .doctor-line {
      margin: 8px 0;
    }
    .syndicate-line {
      margin: 0 0 8px;
    }
    .call-required {
      margin: 4px 0 0;
      font-size: 0.8rem;
    }

    mat-dialog-content {
      inline-size: min(720px, 92vw);
      max-inline-size: 100%;
      box-sizing: border-box;
    }
  `,
})
export class ClinicRequestApproveDialog {
  private readonly api = inject(ConsoleApi);
  private readonly toast = inject(ToastService);
  private readonly languages = inject(LanguageService);
  private readonly dialogRef = inject(
    MatDialogRef<ClinicRequestApproveDialog, ClinicSignupApprovalResult | null>,
  );
  protected readonly request = inject<ClinicSignupRequest>(MAT_DIALOG_DATA);

  /** The clinic the doctor named, the line he can be reached on, and the place he chose: all editable, none invented. */
  protected draft = {
    doctorNameAr: this.request.doctorNameAr ?? '',
    doctorNameEn: containsArabic(this.request.doctorNameEn ?? '')
      ? ''
      : (this.request.doctorNameEn ?? ''),
    nameAr: this.request.clinicNameAr ?? '',
    nameEn: containsArabic(this.request.clinicNameEn ?? '') ? '' : (this.request.clinicNameEn ?? ''),
    addressAr: '',
    addressEn: '',
    governorateId: this.request.governorateId ?? '',
    cityId: this.request.cityId ?? '',
    phone: this.request.phone ?? '',
    slug: '',
  };
  protected busy = false;
  protected readonly callConfirmed = signal(false);
  protected readonly doctorNameEnNeedsEntry = containsArabic(this.request.doctorNameEn ?? '');
  protected readonly clinicNameEnNeedsEntry = containsArabic(this.request.clinicNameEn ?? '');
  protected readonly referenceFailed = signal(false);
  protected readonly placesLoading = signal(false);
  private readonly placeList = signal<Places>({ governorates: [] });
  protected readonly governorates = computed(() => this.placeList().governorates);

  constructor() {
    this.loadPlaces();
  }

  protected retryPlaces(): void {
    this.loadPlaces();
  }

  private loadPlaces(): void {
    if (this.placesLoading()) return;
    this.placesLoading.set(true);
    this.api.places().subscribe({
      next: (places) => {
        this.placeList.set(places);
        this.referenceFailed.set(false);
        this.placesLoading.set(false);
      },
      error: () => {
        this.referenceFailed.set(true);
        this.placesLoading.set(false);
      },
    });
  }

  protected doctorName(): string {
    return localized(this.languages.language(), this.request.doctorNameAr, this.request.doctorNameEn);
  }

  protected specialtyName(): string {
    return localized(
      this.languages.language(),
      this.request.specialtyNameAr,
      this.request.specialtyNameEn,
    );
  }

  protected cities(): PlaceCity[] {
    return (
      this.governorates().find((governorate) => governorate.id === this.draft.governorateId)?.cities ?? []
    );
  }

  /** A different governorate drops a city that does not belong to it. */
  protected governorateChanged(): void {
    if (!this.cities().some((city) => city.id === this.draft.cityId)) this.draft.cityId = '';
  }

  /** The syndicate number as the API stores it: digits only, Arabic-Indic digits converted. */
  protected syndicateNumber(): string {
    return toAsciiDigits(this.request.syndicateNumber ?? '').replace(/\D/g, '');
  }

  /** Three to twenty digits, the rule the form and the API apply. A request that breaks it is not approved. */
  protected syndicateError(): string | null {
    return /^\d{3,20}$/.test(this.syndicateNumber()) ? null : 'clinicRequests.syndicateInvalid';
  }

  /**
   * The English name is what the doctor's link and his English listing are built from, so it has to be Latin script:
   * an Arabic name saved in that field would produce a link no one can read.
   */
  protected doctorNameEnError(): string | null {
    if (this.doctorNameEnNeedsEntry && !this.draft.doctorNameEn.trim()) return null;
    return isLatinName(this.draft.doctorNameEn) ? null : 'clinicRequests.latinRequired';
  }

  protected clinicNameEnError(): string | null {
    if (this.clinicNameEnNeedsEntry && !this.draft.nameEn.trim()) return null;
    return isLatinName(this.draft.nameEn) ? null : 'clinicRequests.latinRequired';
  }

  protected phoneError(): string | null {
    const value = this.draft.phone.trim();
    if (!value) return null;
    return normalizeClinicPhone(value) ? null : 'errors.INVALID_CLINIC_PHONE';
  }

  protected slugError(): string | null {
    const value = this.draft.slug.trim();
    if (!value) return null;
    return isValidClinicSlug(value) ? null : 'validation.slug';
  }

  /**
   * The address is the admin's to add, so it is required here; the call is required only for a patient's number, and
   * the API refuses that case anyway if this page ever got it wrong.
   */
  protected complete(): boolean {
    const d = this.draft;
    const governorate = this.governorates().find((one) => one.id === d.governorateId);
    const city = governorate?.cities.find((one) => one.id === d.cityId);
    return (
      [d.doctorNameAr, d.doctorNameEn, d.nameAr, d.nameEn, d.addressAr, d.addressEn, d.phone].every(
        (value) => value.trim().length > 0,
      ) &&
      !this.doctorNameEnError() &&
      !this.clinicNameEnError() &&
      !this.syndicateError() &&
      Boolean(governorate && city) &&
      !this.phoneError() &&
      !this.slugError() &&
      (!this.request.phoneHasPatientAccount || this.callConfirmed())
    );
  }

  protected close(): void {
    this.dialogRef.close(null);
  }

  protected async save(): Promise<void> {
    if (this.busy || !this.complete()) return;
    this.busy = true;
    try {
      const approved = await firstValueFrom(
        this.api.approveClinicSignup(this.request.id, this.payload()),
      );
      this.dialogRef.close(approved);
    } catch (error) {
      // The API's own message names what it refused: a number that is not the doctor's, an account that cannot be
      // converted, or a request already decided. The toast shows it and the dialog stays open on the fields.
      this.toast.error(error);
    } finally {
      this.busy = false;
    }
  }

  private payload(): ClinicSignupApproval {
    const d = this.draft;
    const governorate = this.governorates().find((one) => one.id === d.governorateId);
    const city = governorate?.cities.find((one) => one.id === d.cityId);
    // The API takes the clinic as one object and the confirmation beside it, so a call that was not made can never be
    // read as part of the clinic.
    const clinic: ClinicDraft = {
      nameAr: d.nameAr.trim(),
      nameEn: d.nameEn.trim(),
      addressAr: d.addressAr.trim(),
      addressEn: d.addressEn.trim(),
      governorateId: d.governorateId || null,
      cityId: d.cityId || null,
      // The names travel with the ids so anything that still reads the text columns stays in step.
      city: city?.nameEn ?? '',
      region: governorate?.nameEn ?? null,
      phone: normalizeClinicPhone(d.phone) ?? d.phone.trim(),
      timezone: 'Africa/Cairo',
      slug: d.slug.trim() || null,
      latitude: null,
      longitude: null,
    };
    return {
      clinic,
      doctorNameAr: d.doctorNameAr.trim(),
      doctorNameEn: d.doctorNameEn.trim(),
      patientAccountCallConfirmed: this.request.phoneHasPatientAccount && this.callConfirmed(),
    };
  }
}

/** True when a value contains Arabic-script letters, rather than an English name. */
function containsArabic(value: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(value);
}

/** Letters, digits and the punctuation a name carries, and nothing outside Latin script. */
function isLatinName(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && /^[A-Za-z0-9 .,'&()/-]+$/.test(trimmed);
}
