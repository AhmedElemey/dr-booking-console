import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, firstValueFrom } from 'rxjs';

import { ConsoleApi } from '../../core/api/console.api';
import { CityDraft, GovernorateDraft, PlaceCity, PlaceGovernorate } from '../../core/api/models';
import { ToastService } from '../../core/http/toast.service';

/** The governorate form: an id means the form corrects that row instead of adding one. */
interface GovernorateForm {
  id: string | null;
  code: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number | null;
  isActive: boolean;
}

/** The city form, always inside one governorate. */
interface CityForm {
  id: string | null;
  governorateId: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number | null;
  isActive: boolean;
}

/**
 * The platform's place list (item 13): the 27 governorates of Egypt and the cities and markaz inside each one, which the
 * platform ships as seed data and the supervisor corrects here. A town is a row, not a deployment: a clinic is created
 * in a city from this list, and a patient picks their own from it, so a town typed two ways can no longer split what
 * patients search.
 */
@Component({
  selector: 'app-places-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    TranslatePipe,
  ],
  template: `
    <div class="page-head">
      <div>
        <h1>{{ 'places.title' | translate }}</h1>
        <p class="muted">{{ 'places.subtitle' | translate }}</p>
      </div>
      <button mat-flat-button type="button" (click)="startGovernorate()">
        <mat-icon>add</mat-icon>
        {{ 'places.addGovernorate' | translate }}
      </button>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }
    @if (failed()) {
      <p class="error" role="alert">{{ 'places.unavailable' | translate }}</p>
    }

    @if (governorateForm(); as form) {
      <section class="form-card">
        <h2>
          {{ (form.id ? 'places.editGovernorate' : 'places.addGovernorate') | translate }}
        </h2>
        <div class="grid">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'places.nameAr' | translate }}</mat-label>
            <input matInput dir="rtl" [(ngModel)]="form.nameAr" name="governorateNameAr" />
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'places.nameEn' | translate }}</mat-label>
            <input matInput dir="ltr" [(ngModel)]="form.nameEn" name="governorateNameEn" />
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'places.code' | translate }}</mat-label>
            <input matInput dir="ltr" [(ngModel)]="form.code" name="governorateCode" />
            <mat-hint>{{ 'places.codeHint' | translate }}</mat-hint>
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'places.order' | translate }}</mat-label>
            <input matInput type="number" [(ngModel)]="form.sortOrder" name="governorateOrder" />
          </mat-form-field>
        </div>
        <mat-checkbox [(ngModel)]="form.isActive" name="governorateActive">
          {{ 'places.active' | translate }}
        </mat-checkbox>
        <div class="actions">
          <button mat-button type="button" (click)="governorateForm.set(null)">
            {{ 'common.cancel' | translate }}
          </button>
          <button
            mat-flat-button
            type="button"
            [disabled]="busy() || !form.nameAr.trim() || !form.nameEn.trim()"
            (click)="saveGovernorate()"
          >
            {{ 'common.save' | translate }}
          </button>
        </div>
      </section>
    }

    @for (governorate of governorates(); track governorate.id) {
      <section class="place-card">
        <header>
          <div>
            <h2>{{ governorate.nameEn }} <span class="muted">{{ governorate.nameAr }}</span></h2>
            <p class="muted">
              {{ governorate.code }} · {{ governorate.cities.length }} {{ 'places.citiesCount' | translate }}
              @if (!governorate.isActive) {
                · {{ 'places.inactive' | translate }}
              }
            </p>
          </div>
          <div class="actions">
            <button mat-button type="button" (click)="startCity(governorate)">
              <mat-icon>add</mat-icon>
              {{ 'places.addCity' | translate }}
            </button>
            <button mat-button type="button" (click)="startGovernorate(governorate)">
              <mat-icon>edit</mat-icon>
              {{ 'common.edit' | translate }}
            </button>
          </div>
        </header>

        @if (cityForm(); as form) {
          @if (form.governorateId === governorate.id) {
            <div class="city-form">
              <h3>{{ (form.id ? 'places.editCity' : 'places.addCity') | translate }}</h3>
              <div class="grid">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>{{ 'places.nameAr' | translate }}</mat-label>
                  <input matInput dir="rtl" [(ngModel)]="form.nameAr" name="cityNameAr" />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>{{ 'places.nameEn' | translate }}</mat-label>
                  <input matInput dir="ltr" [(ngModel)]="form.nameEn" name="cityNameEn" />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>{{ 'places.order' | translate }}</mat-label>
                  <input matInput type="number" [(ngModel)]="form.sortOrder" name="cityOrder" />
                </mat-form-field>
              </div>
              <mat-checkbox [(ngModel)]="form.isActive" name="cityActive">
                {{ 'places.active' | translate }}
              </mat-checkbox>
              <div class="actions">
                <button mat-button type="button" (click)="cityForm.set(null)">
                  {{ 'common.cancel' | translate }}
                </button>
                <button
                  mat-flat-button
                  type="button"
                  [disabled]="busy() || !form.nameAr.trim() || !form.nameEn.trim()"
                  (click)="saveCity()"
                >
                  {{ 'common.save' | translate }}
                </button>
              </div>
            </div>
          }
        }

        <ul class="city-list">
          @for (city of governorate.cities; track city.id) {
            <li>
              <span>{{ city.nameEn }}</span>
              <span class="muted">{{ city.nameAr }}</span>
              @if (!city.isActive) {
                <span class="muted">{{ 'places.inactive' | translate }}</span>
              }
              <button mat-button type="button" (click)="startCity(governorate, city)">
                {{ 'common.edit' | translate }}
              </button>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    .page-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      margin-block-end: 16px;
    }
    .muted {
      color: var(--mat-sys-on-surface-variant);
    }
    .error {
      color: var(--mat-sys-error);
    }
    .form-card,
    .place-card {
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 12px;
      padding: 16px;
      margin-block-end: 16px;
    }
    .place-card header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
      gap: 8px 16px;
    }
    .grid mat-form-field {
      inline-size: 100%;
      min-inline-size: 0;
    }
    .actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      flex-wrap: wrap;
    }
    .city-form {
      margin-block-start: 12px;
      padding-block-start: 12px;
      border-block-start: 1px solid var(--mat-sys-outline-variant);
    }
    .city-list {
      list-style: none;
      padding: 0;
      margin: 12px 0 0;
      display: grid;
      gap: 4px;
    }
    .city-list li {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .city-list li button {
      margin-inline-start: auto;
    }
  `,
})
export class PlacesPage {
  private readonly api = inject(ConsoleApi);
  private readonly toast = inject(ToastService);

  private readonly list = signal<PlaceGovernorate[]>([]);
  protected readonly governorates = computed(() => this.list());
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly governorateForm = signal<GovernorateForm | null>(null);
  protected readonly cityForm = signal<CityForm | null>(null);

  constructor() {
    void this.reload();
  }

  private async reload(): Promise<void> {
    this.loading.set(true);
    try {
      this.list.set((await firstValueFrom(this.api.places())).governorates);
      this.failed.set(false);
    } catch {
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  /** An empty form adds a governorate; one carrying a governorate corrects it. */
  protected startGovernorate(governorate?: PlaceGovernorate): void {
    this.cityForm.set(null);
    this.governorateForm.set(
      governorate
        ? {
            id: governorate.id,
            code: governorate.code,
            nameAr: governorate.nameAr,
            nameEn: governorate.nameEn,
            sortOrder: governorate.sortOrder,
            isActive: governorate.isActive,
          }
        : { id: null, code: '', nameAr: '', nameEn: '', sortOrder: null, isActive: true },
    );
  }

  protected startCity(governorate: PlaceGovernorate, city?: PlaceCity): void {
    this.cityForm.set(
      city
        ? {
            id: city.id,
            governorateId: governorate.id,
            nameAr: city.nameAr,
            nameEn: city.nameEn,
            sortOrder: city.sortOrder,
            isActive: city.isActive,
          }
        : {
            id: null,
            governorateId: governorate.id,
            nameAr: '',
            nameEn: '',
            sortOrder: null,
            isActive: true,
          },
    );
  }

  protected async saveGovernorate(): Promise<void> {
    const form = this.governorateForm();
    if (!form || this.busy()) return;
    const draft: GovernorateDraft = {
      // A code is only sent when it was typed: the server derives one from the English name otherwise, and an edit that
      // left the field alone keeps the code it already has.
      code: form.code.trim() || null,
      nameAr: form.nameAr.trim(),
      nameEn: form.nameEn.trim(),
      sortOrder: form.sortOrder,
      isActive: form.isActive,
    };
    await this.save(() =>
      form.id
        ? this.api.updateGovernorate(form.id, draft)
        : this.api.createGovernorate(draft),
    );
    this.governorateForm.set(null);
  }

  protected async saveCity(): Promise<void> {
    const form = this.cityForm();
    if (!form || this.busy()) return;
    const draft: CityDraft = {
      governorateId: form.governorateId,
      nameAr: form.nameAr.trim(),
      nameEn: form.nameEn.trim(),
      sortOrder: form.sortOrder,
      isActive: form.isActive,
    };
    await this.save(() => (form.id ? this.api.updateCity(form.id, draft) : this.api.createCity(draft)));
    this.cityForm.set(null);
  }

  private async save(call: () => Observable<unknown>): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(call());
      this.toast.success('places.savedToast');
      await this.reload();
    } catch (error) {
      // The API's own message names the field to fix (a duplicate name, a missing code).
      this.toast.error(error);
    } finally {
      this.busy.set(false);
    }
  }
}
