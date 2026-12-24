import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ConsoleApi } from '../../core/api/console.api';
import { Clinic, PlatformCoupon, PlatformCouponInput } from '../../core/api/models';
import { LanguageService } from '../../core/i18n/language.service';
import { localized } from '../../core/i18n/localized';
import { fieldErrorsByField, knownApiMessageKey } from '../../core/http/error-codes';
import { ToastService } from '../../core/http/toast.service';

/** The form as the fields hold it: dates as yyyy-mm-dd, numbers as text until they are sent. */
interface CouponDraft {
  code: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  discountType: 'Percent' | 'Fixed';
  value: number | null;
  maxDiscountEgp: number | null;
  validFrom: string;
  validTo: string;
  maxRedemptions: number | null;
  perPatientLimit: number | null;
  isActive: boolean;
  appliesToAllClinics: boolean;
  clinicIds: string[];
  funding: 'Clinic' | 'Platform';
  firstBookingOnly: boolean;
}

/**
 * The platform's own coupons: one code the platform runs across clinics. A clinic's own coupons stay in its dashboard,
 * and the discount these carry is the platform's unless the console says the clinic pays it.
 */
@Component({
  selector: 'app-platform-coupons-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'platformCoupons.title' | translate }}</h1>
        <p class="muted">{{ 'platformCoupons.subtitle' | translate }}</p>
      </div>
      <button mat-flat-button type="button" (click)="startNew()">
        <mat-icon>add</mat-icon>{{ 'platformCoupons.new' | translate }}
      </button>
    </div>

    <div class="range">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ 'platformCoupons.search' | translate }}</mat-label>
        <input matInput [ngModel]="search()" (ngModelChange)="search.set($event)" name="q" />
      </mat-form-field>
      <button mat-stroked-button type="button" (click)="load()">
        <mat-icon>search</mat-icon>{{ 'platformCoupons.show' | translate }}
      </button>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (draft(); as d) {
      <form class="coupon-form" (ngSubmit)="save()">
        <h2>{{ (editingId() ? 'platformCoupons.editTitle' : 'platformCoupons.newTitle') | translate }}</h2>

        <div class="grid">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.code' | translate }}</mat-label>
            <input matInput [(ngModel)]="d.code" name="code" dir="ltr" required maxlength="20" />
            @for (message of fieldError('code'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.discountType' | translate }}</mat-label>
            <mat-select [(ngModel)]="d.discountType" name="discountType">
              <mat-option value="Percent">{{ 'platformCoupons.percent' | translate }}</mat-option>
              <mat-option value="Fixed">{{ 'platformCoupons.fixed' | translate }}</mat-option>
            </mat-select>
            @for (message of fieldError('discountType'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.value' | translate }}</mat-label>
            <input matInput type="number" [(ngModel)]="d.value" name="value" min="1" required />
            @for (message of fieldError('value'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.maxDiscount' | translate }}</mat-label>
            <input matInput type="number" [(ngModel)]="d.maxDiscountEgp" name="maxDiscountEgp" min="1" />
            @for (message of fieldError('maxDiscountEgp'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.titleAr' | translate }}</mat-label>
            <input matInput [(ngModel)]="d.titleAr" name="titleAr" required maxlength="200" />
            @for (message of fieldError('titleAr'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.titleEn' | translate }}</mat-label>
            <input matInput [(ngModel)]="d.titleEn" name="titleEn" required maxlength="200" dir="ltr" />
            @for (message of fieldError('titleEn'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.descriptionAr' | translate }}</mat-label>
            <input matInput [(ngModel)]="d.descriptionAr" name="descriptionAr" maxlength="1000" />
            @for (message of fieldError('descriptionAr'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.descriptionEn' | translate }}</mat-label>
            <input matInput [(ngModel)]="d.descriptionEn" name="descriptionEn" maxlength="1000" dir="ltr" />
            @for (message of fieldError('descriptionEn'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.validFrom' | translate }}</mat-label>
            <input matInput type="date" [(ngModel)]="d.validFrom" name="validFrom" required />
            @for (message of fieldError('validFrom'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.validTo' | translate }}</mat-label>
            <input matInput type="date" [(ngModel)]="d.validTo" name="validTo" required />
            @for (message of fieldError('validTo'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.maxRedemptions' | translate }}</mat-label>
            <input matInput type="number" [(ngModel)]="d.maxRedemptions" name="maxRedemptions" min="1" />
            @for (message of fieldError('maxRedemptions'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.perPatientLimit' | translate }}</mat-label>
            <input matInput type="number" [(ngModel)]="d.perPatientLimit" name="perPatientLimit" min="1" />
            @for (message of fieldError('perPatientLimit'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.funding' | translate }}</mat-label>
            <mat-select [(ngModel)]="d.funding" name="funding">
              <mat-option value="Clinic">{{ 'platformCoupons.fundingClinic' | translate }}</mat-option>
              <mat-option value="Platform">{{ 'platformCoupons.fundingPlatform' | translate }}</mat-option>
            </mat-select>
            <!-- One hint per field: Material refuses a second one, so the reason takes the helper line's place. -->
            @if (fieldError('funding').length) {
              @for (message of fieldError('funding'); track message) {
                <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
              }
            } @else {
              <mat-hint>{{ 'platformCoupons.fundingHint' | translate }}</mat-hint>
            }
          </mat-form-field>

          <!-- A coupon the platform can hand to a patient who has never booked: the API refuses it for an account
               that has booked before, so the supervisor has to say so on purpose. -->
          <mat-checkbox [(ngModel)]="d.firstBookingOnly" name="firstBookingOnly">
            {{ 'platformCoupons.firstBookingOnly' | translate }}
          </mat-checkbox>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'platformCoupons.clinics' | translate }}</mat-label>
            <mat-select
              [(ngModel)]="d.appliesToAllClinics"
              name="appliesToAllClinics"
              (ngModelChange)="onScopeChange($event)"
            >
              <mat-option [value]="true">{{ 'platformCoupons.allClinics' | translate }}</mat-option>
              <mat-option [value]="false">{{ 'platformCoupons.selectedClinics' | translate }}</mat-option>
            </mat-select>
          </mat-form-field>
        </div>

        @if (!d.appliesToAllClinics) {
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="wide">
            <mat-label>{{ 'platformCoupons.pickClinics' | translate }}</mat-label>
            <mat-select [(ngModel)]="d.clinicIds" name="clinicIds" multiple>
              @for (clinic of clinics(); track clinic.id) {
                <mat-option [value]="clinic.id">{{ clinicName(clinic) }}</mat-option>
              }
            </mat-select>
            @for (message of fieldError('clinicIds'); track message) {
              <mat-hint class="field-error" role="alert">{{ message }}</mat-hint>
            }
          </mat-form-field>
        }

        <label class="check">
          <input type="checkbox" [(ngModel)]="d.isActive" name="isActive" />
          <span>{{ 'platformCoupons.isActive' | translate }}</span>
        </label>

        <div class="actions">
          <button mat-flat-button type="submit" [disabled]="saving()">
            <mat-icon>save</mat-icon>{{ 'platformCoupons.save' | translate }}
          </button>
          <button mat-stroked-button type="button" (click)="cancel()">
            {{ 'platformCoupons.cancel' | translate }}
          </button>
        </div>
      </form>
    }

    @if (!loading() && rows().length === 0) {
      <div class="empty">
        <mat-icon>sell</mat-icon>
        <p>{{ 'platformCoupons.empty' | translate }}</p>
      </div>
    }

    @for (coupon of rows(); track coupon.id) {
      <article class="coupon">
        <div class="coupon-head">
          <strong dir="ltr">{{ coupon.code }}</strong>
          <span class="state" [class.off]="!coupon.isActive">
            {{ (coupon.isActive ? 'platformCoupons.active' : 'platformCoupons.inactive') | translate }}
          </span>
          <span class="state">{{ 'platformCoupons.redemptions' | translate: { count: coupon.redemptionsCount } }}</span>
        </div>
        <h3>{{ title(coupon) }}</h3>
        <p class="muted">{{ discountLabel(coupon) }}</p>
        <p class="muted">{{ datesLabel(coupon) }}</p>
        <p class="muted">
          {{
            (coupon.appliesToAllClinics ? 'platformCoupons.reachesAll' : 'platformCoupons.reachesSelected')
              | translate: { count: coupon.clinics.length }
          }}
          · {{ 'platformCoupons.fundedBy' | translate }}:
          {{ (coupon.funding === 'Platform' ? 'platformCoupons.fundingPlatform' : 'platformCoupons.fundingClinic') | translate }}
        </p>
        <div class="actions">
          <button mat-stroked-button type="button" (click)="startEdit(coupon)">
            <mat-icon>edit</mat-icon>{{ 'platformCoupons.edit' | translate }}
          </button>
        </div>
      </article>
    }
  `,
  styles: `
    .page-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
    }
    .range,
    .actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
      gap: 0.75rem 1rem;
    }
    .wide {
      width: 100%;
    }
    .coupon-form {
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 1rem;
      padding: 1rem;
      margin-block: 1rem;
      display: grid;
      gap: 0.75rem;
    }
    .coupon {
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 1rem;
      padding: 1rem;
      margin-block: 1rem;
      display: grid;
      gap: 0.35rem;
    }
    .coupon-head {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    .state {
      font-size: 0.8rem;
      padding: 0.15rem 0.6rem;
      border-radius: 999px;
      background: var(--mat-sys-surface-container-high);
    }
    .state.off {
      opacity: 0.7;
    }
    .check {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .empty {
      text-align: center;
      padding: 3rem 1rem;
      opacity: 0.7;
    }
    .muted {
      opacity: 0.75;
    }
    .field-error {
      color: var(--mat-sys-error);
    }
  `,
})
export class PlatformCouponsPage {
  private readonly api = inject(ConsoleApi);
  private readonly toast = inject(ToastService);
  private readonly languages = inject(LanguageService);
  private readonly translate = inject(TranslateService);

  protected readonly rows = signal<PlatformCoupon[]>([]);
  protected readonly clinics = signal<Clinic[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly search = signal('');
  protected readonly draft = signal<CouponDraft | null>(null);
  protected readonly editingId = signal<string | null>(null);
  /** What the API refused, by field: the reason belongs under the field it names, not only in a toast (item 11). */
  protected readonly fieldErrors = signal<Record<string, string[]>>({});

  constructor() {
    void this.load();
    void this.loadClinics();
  }

  // A percent reads as a percentage of the price and a fixed amount as money, the same way the clinic's own coupons read.
  protected discountLabel(coupon: PlatformCoupon): string {
    const value = coupon.discountType === 'Percent'
      ? `${coupon.value}%`
      : `${coupon.value} ${this.translate.instant('platformCoupons.currency')}`;
    return this.translate.instant(
      coupon.discountType === 'Percent' ? 'platformCoupons.percentOff' : 'platformCoupons.fixedOff',
      { value },
    );
  }

  protected datesLabel(coupon: PlatformCoupon): string {
    return this.translate.instant('platformCoupons.dates', {
      from: this.dateLabel(coupon.validFrom),
      to: this.dateLabel(coupon.validTo),
    });
  }

  private dateLabel(day: string): string {
    const [year, month, date] = day.slice(0, 10).split('-').map(Number);
    if (!year || !month || !date) {
      return day;
    }

    return new Intl.DateTimeFormat(this.languages.language() === 'en' ? 'en-GB' : 'ar-EG', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(year, month - 1, date)));
  }

  protected title(coupon: PlatformCoupon): string {
    return localized(this.languages.language(), coupon.titleAr, coupon.titleEn);
  }

  protected clinicName(clinic: Clinic): string {
    return localized(this.languages.language(), clinic.nameAr, clinic.nameEn);
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    try {
      const page = await this.first(this.api.platformCoupons(this.search() || null, 1, 100));
      this.rows.set(page.items);
    } catch {
      this.toast.error('platformCoupons.loadFailed');
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * The reasons for one field: the ones this page found before sending and the ones the API gave, in the console's
   * language where it has its own wording.
   */
  protected fieldError(field: string): string[] {
    return (this.fieldErrors()[field.toLowerCase()] ?? []).map((message) => {
      const key =
        knownApiMessageKey(message) ??
        (message.startsWith('platformCoupons.') || message.startsWith('validation.') ? message : null);
      return key ? this.translate.instant(key) : message;
    });
  }

  /**
   * The reasons to refuse a draft before it leaves the page, one key per field, so an empty form is answered where the
   * supervisor is looking instead of by one general sentence from the API (C4).
   */
  private reasons(draft: CouponDraft): Record<string, string[]> {
    const reasons: Record<string, string[]> = {};
    const add = (field: string, key: string): void => {
      (reasons[field] ??= []).push(key);
    };

    // The API's own rule for a code, checked here first: 3 to 20 characters, A-Z, digits and hyphens, on the code the
    // console is about to send. The field already stops at 20 characters, so one text states the whole rule.
    const code = draft.code.trim().toUpperCase();
    if (!code) {
      add('code', 'platformCoupons.errors.codeRequired');
    } else if (!/^[A-Z0-9-]{3,20}$/.test(code)) {
      add('code', 'validation.couponCode');
    }

    if (!draft.titleAr.trim()) {
      add('titlear', 'platformCoupons.errors.titleArRequired');
    }
    if (!draft.titleEn.trim()) {
      add('titleen', 'platformCoupons.errors.titleEnRequired');
    }

    if (draft.value === null) {
      add('value', 'platformCoupons.errors.valueRequired');
    } else if (draft.value <= 0) {
      add('value', 'validation.couponValue');
    } else if (draft.discountType === 'Percent' && draft.value > 100) {
      add('value', 'validation.couponPercent');
    } else if (draft.discountType === 'Fixed' && draft.value > 1_000_000) {
      // The API holds a fixed discount to a million, like every other money amount it takes.
      add('value', 'platformCoupons.errors.fixedAtMostMillion');
    }

    if (draft.maxDiscountEgp !== null && draft.maxDiscountEgp <= 0) {
      add('maxdiscountegp', 'platformCoupons.errors.maxDiscountPositive');
    }

    if (!draft.validFrom) {
      add('validfrom', 'platformCoupons.errors.validFromRequired');
    }
    if (!draft.validTo) {
      add('validto', 'platformCoupons.errors.validToRequired');
    } else if (draft.validFrom && draft.validTo < draft.validFrom) {
      add('validto', 'validation.couponDates');
    }

    if (draft.maxRedemptions !== null && draft.maxRedemptions < 1) {
      add('maxredemptions', 'platformCoupons.errors.maxRedemptionsPositive');
    }
    if (draft.perPatientLimit !== null && draft.perPatientLimit < 1) {
      add('perpatientlimit', 'platformCoupons.errors.perPatientLimitPositive');
    }
    if (!draft.appliesToAllClinics && draft.clinicIds.length === 0) {
      add('clinicids', 'platformCoupons.errors.clinicsRequired');
    }

    return reasons;
  }

  protected startNew(): void {
    this.editingId.set(null);
    this.fieldErrors.set({});
    this.draft.set({
      code: '',
      titleAr: '',
      titleEn: '',
      descriptionAr: '',
      descriptionEn: '',
      discountType: 'Percent',
      value: 10,
      maxDiscountEgp: null,
      validFrom: '',
      validTo: '',
      maxRedemptions: null,
      perPatientLimit: 1,
      isActive: true,
      appliesToAllClinics: true,
      clinicIds: [],
      funding: 'Clinic',
      firstBookingOnly: false,
    });
  }

  protected startEdit(coupon: PlatformCoupon): void {
    this.editingId.set(coupon.id);
    this.fieldErrors.set({});
    this.draft.set({
      code: coupon.code,
      titleAr: coupon.titleAr,
      titleEn: coupon.titleEn,
      descriptionAr: coupon.descriptionAr ?? '',
      descriptionEn: coupon.descriptionEn ?? '',
      discountType: coupon.discountType,
      value: coupon.value,
      maxDiscountEgp: coupon.maxDiscountEgp,
      validFrom: coupon.validFrom,
      validTo: coupon.validTo,
      maxRedemptions: coupon.maxRedemptions,
      perPatientLimit: coupon.perPatientLimit,
      isActive: coupon.isActive,
      appliesToAllClinics: coupon.appliesToAllClinics,
      clinicIds: coupon.clinics.map((c) => c.clinicId),
      funding: coupon.funding,
      firstBookingOnly: coupon.firstBookingOnly ?? false,
    });
  }

  protected cancel(): void {
    this.draft.set(null);
    this.editingId.set(null);
    this.fieldErrors.set({});
  }

  protected onScopeChange(all: boolean): void {
    const draft = this.draft();
    if (draft && all) {
      this.draft.set({ ...draft, appliesToAllClinics: true, clinicIds: [] });
    }
  }

  protected async save(): Promise<void> {
    const draft = this.draft();
    if (!draft) {
      return;
    }

    // Checked here first: a form the page can already answer is not sent, and every reason sits under its own field.
    const reasons = this.reasons(draft);
    if (Object.keys(reasons).length > 0) {
      this.fieldErrors.set(reasons);
      return;
    }

    const input: PlatformCouponInput = {
      code: draft.code.trim().toUpperCase(),
      titleAr: draft.titleAr.trim(),
      titleEn: draft.titleEn.trim(),
      descriptionAr: draft.descriptionAr.trim() || null,
      descriptionEn: draft.descriptionEn.trim() || null,
      discountType: draft.discountType,
      value: draft.value ?? 0,
      maxDiscountEgp: draft.maxDiscountEgp,
      validFrom: draft.validFrom,
      validTo: draft.validTo,
      maxRedemptions: draft.maxRedemptions,
      perPatientLimit: draft.perPatientLimit ?? 1,
      isActive: draft.isActive,
      appliesToAllClinics: draft.appliesToAllClinics,
      clinicIds: draft.appliesToAllClinics ? [] : draft.clinicIds,
      funding: draft.funding,
      firstBookingOnly: draft.firstBookingOnly,
    };

    // Each attempt starts clean: a reason from the previous attempt must not outlive the field it was about.
    this.fieldErrors.set({});
    this.saving.set(true);
    try {
      const id = this.editingId();
      if (id) {
        await this.first(this.api.updatePlatformCoupon(id, input));
        this.toast.success('platformCoupons.saved');
      } else {
        await this.first(this.api.createPlatformCoupon(input));
        this.toast.success('platformCoupons.created');
      }

      this.cancel();
      await this.load();
    } catch (error) {
      // A 400 names the fields it refused: each reason goes under its own field, where the supervisor is looking.
      // Anything else has no field to sit under, so the API's own message goes in a toast instead of a generic line.
      const byField = fieldErrorsByField(error);
      this.fieldErrors.set(byField);
      if (Object.keys(byField).length === 0) {
        this.toast.error(error);
      }
    } finally {
      this.saving.set(false);
    }
  }

  private async loadClinics(): Promise<void> {
    try {
      const page = await this.first(this.api.clinics(1, 100));
      this.clinics.set(page.items);
    } catch {
      // The picker stays empty; the coupon can still be for every clinic.
    }
  }

  private first<T>(source: { subscribe: (next: (value: T) => void, error: (error: unknown) => void) => unknown }): Promise<T> {
    return new Promise<T>((resolve, reject) => source.subscribe(resolve, reject));
  }
}
