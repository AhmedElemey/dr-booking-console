import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxChange, MatCheckboxModule } from '@angular/material/checkbox';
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
import {
  AuditEntry,
  Clinic,
  ClinicFeatures,
  ClinicMember,
  ClinicSubscription,
  FeatureDefinition,
  FeatureValue,
  Specialty,
  SubscriptionPayment,
} from '../../core/api/models';
import { errorCode } from '../../core/http/error-codes';
import { ToastService } from '../../core/http/toast.service';
import { LanguageService } from '../../core/i18n/language.service';
import { ConsoleDatePipe } from '../../core/i18n/console-date.pipe';
import { localized } from '../../core/i18n/localized';

/**
 * One clinic: its switches and its audit trail. There is nothing to provision here, because a clinic is a row in the
 * clinic's own table and its switches are rows next to it.
 *
 * There is no deposit field: the deposit is locked by the owner's decision and the backend stores null for it, so
 * offering a box that writes nothing would be a lie.
 */
/**
 * A switch can be on and still reach nothing (B19): patient import and prescription templates both write into the
 * patient record, and a treatment plan discount is a percentage off a dental plan. The API's catalog carries the names,
 * not the dependency, so the dependency lives here and the row says which parent is off.
 */
const NEEDS: Readonly<Record<string, readonly string[]>> = {
  patientImport: ['patientRecords'],
  prescriptionTemplates: ['patientRecords'],
  treatmentPlanDiscount: ['dentalPlans'],
};

@Component({
  selector: 'app-clinic-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    RouterLink,
    MatPaginatorModule,
    TranslatePipe,
    ConsoleDatePipe,
  ],
  template: `
    <!-- QA C-18: an id that is not a clinic used to draw this page with empty sections and no word about it. -->
    @if (notFound()) {
      <div class="empty">
        <mat-icon>search_off</mat-icon>
        <p>{{ 'clinic.notFound' | translate }}</p>
        <a mat-button routerLink="/clinics">{{ 'clinic.backToClinics' | translate }}</a>
      </div>
    } @else {
    <div class="page-head">
      <div>
        <a mat-button routerLink="/clinics"
          ><mat-icon>arrow_back</mat-icon>{{ 'common.back' | translate }}</a
        >
        <h1>{{ clinic() ? name(clinic()!) : ('clinics.features' | translate) }}</h1>
        <p class="muted">{{ 'clinic.switchesHint' | translate }}</p>
      </div>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (groups().length > 0) {
      <section class="clinic-card stack">
        @for (group of groups(); track group.name) {
          <div class="feature-group">
            <h2>{{ 'groups.' + group.name | translate }}</h2>
            <div class="feature-list">
              @for (feature of group.features; track feature.key) {
                <div class="feature-row">
                  <div class="feature-text">
                    <strong>{{ featureName(feature) }}</strong>
                    <small>{{ featureDescription(feature) }}</small>
                    <!-- QA C-27: a key the answer does not carry is unknown, not off. Drawing it as Off said the clinic
                         had turned it off when nobody had said anything about it. -->
                    @if (valueOf(feature.key); as value) {
                      <small class="status-chip" [class.off]="!value.effective">
                        {{ (value.effective ? 'clinic.on' : 'clinic.off') | translate }}
                        @if (value.hasOverride) {
                          · {{ 'clinic.overridden' | translate }}
                        }
                      </small>
                      @if (value.platform) {
                        <small class="muted">{{ 'clinic.platformHint' | translate }}</small>
                      }
                      @if (needsNote(feature); as needs) {
                        <small class="muted needs">{{ 'clinic.needs' | translate: { features: needs } }}</small>
                      }
                    } @else {
                      <small class="status-chip unknown-chip">{{
                        'clinic.unknown' | translate
                      }}</small>
                      <small class="muted">{{ 'clinic.unknownHint' | translate }}</small>
                    }
                  </div>
                  <div class="actions">
                    @if (valueOf(feature.key)?.platform) {
                      <!-- A platform key is one answer for every clinic: a switch here would be refused. -->
                      <small class="status-chip platform-chip">{{
                        'clinic.platform' | translate
                      }}</small>
                    } @else {
                      <button mat-button type="button" (click)="setOverride(feature.key, true)">
                        {{ 'clinic.enable' | translate }}
                      </button>
                      <button mat-button type="button" (click)="setOverride(feature.key, false)">
                        {{ 'clinic.disable' | translate }}
                      </button>
                      <button mat-button type="button" (click)="setOverride(feature.key, null)">
                        {{ 'clinic.useDefault' | translate }}
                      </button>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
        }
      </section>
    }

    <section class="clinic-card stack">
      <h2>{{ 'clinic.teamTitle' | translate }}</h2>
      <p class="muted">{{ 'clinic.teamHint' | translate }}</p>
      <div class="member-form">
        <mat-form-field appearance="outline">
          <mat-label>{{ 'clinic.memberPhone' | translate }}</mat-label>
          <input
            matInput
            dir="ltr"
            [(ngModel)]="member.phone"
            name="memberPhone"
            placeholder="+201000000000"
          />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'clinic.memberName' | translate }}</mat-label>
          <input matInput [(ngModel)]="member.fullName" name="memberName" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'clinic.memberRole' | translate }}</mat-label>
          <mat-select [(ngModel)]="member.role" name="memberRole" (selectionChange)="roleChanged()">
            <mat-option value="ClinicStaff">{{ 'clinic.roleStaff' | translate }}</mat-option>
            <mat-option value="Doctor">{{ 'clinic.roleDoctor' | translate }}</mat-option>
          </mat-select>
        </mat-form-field>
        @if (member.role === 'Doctor') {
          <mat-form-field appearance="outline">
            <mat-label>{{ 'clinic.doctorNameAr' | translate }}</mat-label>
            <input matInput dir="rtl" [(ngModel)]="member.nameAr" name="memberNameAr" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'clinic.doctorNameEn' | translate }}</mat-label>
            <input matInput dir="ltr" [(ngModel)]="member.nameEn" name="memberNameEn" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'clinic.doctorSpecialty' | translate }}</mat-label>
            <mat-select [(ngModel)]="member.specialtyId" name="memberSpecialty" required>
              @for (specialty of specialties(); track specialty.id) {
                <mat-option [value]="specialty.id">{{ specialty.name }}</mat-option>
              }
            </mat-select>
            @if (specialtiesFailed()) {
              <mat-hint>{{ 'clinic.specialtiesFailed' | translate }}</mat-hint>
            }
          </mat-form-field>
        }
        <!-- The flag lives on the membership, so a doctor who owns the clinic can hold it too: it used to be offered
             only for a staff account. -->
        <mat-checkbox [(ngModel)]="member.isAdmin" name="memberIsAdmin">
          {{ 'clinic.memberIsAdmin' | translate }}
        </mat-checkbox>
      </div>
      <button
        mat-flat-button
        type="button"
        [disabled]="adding() || !memberComplete()"
        (click)="addMember()"
      >
        {{ 'clinic.addMember' | translate }}
      </button>
      <!-- QA C-25: the team was the people this session had added and nothing else, so a flag granted long before the
           page was opened was invisible and could not be changed. The list is the clinic's team as the API holds it. -->
      @if (members().length === 0) {
        <!-- Only once the team has been read: before that, an empty team and an unread one look the same. -->
        @if (memberRead()) {
          <p class="muted">{{ 'clinic.membersEmpty' | translate }}</p>
        }
      } @else {
        <ul class="member-list">
          @for (person of members(); track person.userId) {
            <li>
              <!-- The fallback for a person with no name is their number, and a number is left-to-right too. -->
              <strong [attr.dir]="person.fullName ? null : 'ltr'">{{
                person.fullName || person.phone
              }}</strong>
              <!-- QA C-28: a phone number is left-to-right whatever the page is. Without this the leading plus takes
                   the paragraph's direction and reads at the end of the number in Arabic: 201000000011+ instead of
                   +201000000011. The admins table already wraps its phones this way. -->
              <span class="muted"
                ><span dir="ltr">{{ person.phone }}</span> · {{ roleLabel(person) | translate }}</span
              >
              @if (specialtyName(person); as specialty) {
                <span class="member-specialty">{{ specialty }}</span>
              }
              <mat-checkbox
                [checked]="person.isClinicAdmin"
                (change)="setAdmin(person, $event)"
                [name]="'memberAdmin-' + person.userId"
                >{{ 'clinic.memberIsAdmin' | translate }}</mat-checkbox
              >
            </li>
          }
        </ul>
        <mat-paginator
          class="members-paginator"
          [length]="memberTotal()"
          [pageSize]="memberPageSize()"
          [pageIndex]="memberPage() - 1"
          [pageSizeOptions]="[20, 50]"
          (page)="turnMembers($event)"
          [attr.aria-label]="'clinic.teamTitle' | translate"
        />
        <p class="muted">
          {{ 'clinic.adminScopeHint' | translate: { name: clinic() ? name(clinic()!) : '' } }}
        </p>
      }
    </section>

    <section class="clinic-card stack">
      <h2>{{ 'subscription.title' | translate }}</h2>
      @if (subscription(); as sub) {
        <p class="muted">
          <strong>{{ sub.planName }}</strong> · {{ money(sub.amountEgp) }} {{ 'common.egp' | translate }} ·
          {{ 'subscription.period.' + sub.period | translate }} ·
          {{ 'subscription.renewsOn' | translate }} {{ sub.renewsOn }}
          @if (sub.due) {
            <span class="status-chip off">{{ 'subscription.due' | translate }}</span>
          }
          @if (sub.status === 'Cancelled') {
            <span class="status-chip off">{{ 'subscription.cancelled' | translate }}</span>
          }
        </p>
      } @else {
        <p class="muted">{{ 'subscription.none' | translate }}</p>
      }

      <div class="subscription-form">
        <mat-form-field appearance="outline">
          <mat-label>{{ 'subscription.plan' | translate }}</mat-label>
          <input matInput [ngModel]="planName()" (ngModelChange)="planName.set($event)" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'subscription.amount' | translate }}</mat-label>
          <input matInput type="number" [ngModel]="amountEgp()" (ngModelChange)="amountEgp.set($event)" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'subscription.periodLabel' | translate }}</mat-label>
          <mat-select [value]="period()" (selectionChange)="period.set($event.value)">
            <mat-option value="Monthly">{{ 'subscription.period.Monthly' | translate }}</mat-option>
            <mat-option value="Yearly">{{ 'subscription.period.Yearly' | translate }}</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'subscription.renewsOn' | translate }}</mat-label>
          <input matInput type="date" [ngModel]="renewsOn()" (ngModelChange)="renewsOn.set($event)" />
        </mat-form-field>
        <button mat-flat-button type="button" [disabled]="savingSubscription()" (click)="saveSubscription()">
          {{ 'common.save' | translate }}
        </button>
        @if (subscription()) {
          <button mat-button type="button" [disabled]="savingSubscription()" (click)="toggleCancelled()">
            {{
              (subscription()!.status === 'Cancelled' ? 'subscription.reopen' : 'subscription.cancelPlan')
                | translate
            }}
          </button>
        }
      </div>

      @if (subscription()) {
        <h3>{{ 'subscription.payments' | translate }}</h3>
        <p class="muted">{{ 'subscription.paymentHint' | translate }}</p>
        <div class="subscription-form">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'subscription.paymentAmount' | translate }}</mat-label>
            <input matInput type="number" [ngModel]="paymentAmount()" (ngModelChange)="paymentAmount.set($event)" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'subscription.paidOn' | translate }}</mat-label>
            <input matInput type="date" [ngModel]="paidOn()" (ngModelChange)="paidOn.set($event)" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'subscription.method' | translate }}</mat-label>
            <mat-select [value]="method()" (selectionChange)="method.set($event.value)">
              @for (m of methods; track m) {
                <mat-option [value]="m">{{ 'subscription.methods.' + m | translate }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'subscription.reference' | translate }}</mat-label>
            <input matInput [ngModel]="reference()" (ngModelChange)="reference.set($event)" />
          </mat-form-field>
          <button mat-flat-button type="button" [disabled]="savingPayment()" (click)="recordPayment()">
            {{ 'subscription.recordPayment' | translate }}
          </button>
        </div>
        @if (payments().length === 0) {
          <p class="muted">{{ 'subscription.noPayments' | translate }}</p>
        } @else {
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">{{ 'subscription.paidOn' | translate }}</th>
                <th scope="col">{{ 'subscription.paymentAmount' | translate }}</th>
                <th scope="col">{{ 'subscription.method' | translate }}</th>
                <th scope="col">{{ 'subscription.reference' | translate }}</th>
                <th scope="col">{{ 'subscription.recordedBy' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (payment of payments(); track payment.id) {
                <tr>
                  <td>{{ payment.paidOn }}</td>
                  <td>{{ money(payment.amountEgp) }} {{ 'common.egp' | translate }}</td>
                  <td>{{ 'subscription.methods.' + payment.method | translate }}</td>
                  <td>{{ payment.reference || '-' }}</td>
                  <td>{{ payment.recordedBy }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      }
    </section>

    <section class="clinic-card stack">
      <h2>
        {{ 'clinic.audit' | translate }}
        @if (clinic(); as row) {
          <span class="audit-clinic">· {{ name(row) }}</span>
        }
      </h2>
      @if (audit().length === 0) {
        <p class="muted">{{ 'clinic.auditEmpty' | translate }}</p>
      }
      <ul class="audit-list">
        @for (entry of audit(); track entry.id) {
          <li>
            <span class="muted">{{ entry.at | consoleDate }}</span>
            <strong>{{ 'audit.actions.' + entry.action | translate }}</strong>
            @if (changeOf(entry); as change) {
              @if (change.key) {
                <span class="audit-key">{{ keyName(change.key) }}</span>
              }
              @if (change.isDefault) {
                <span class="audit-change">{{ change.from | translate }} → <span class="audit-default">{{ 'clinic.defaultValue' | translate }}</span></span>
              } @else {
                <span class="audit-change"
                  >{{ change.from | translate }} → {{ change.to | translate }}</span
                >
              }
            }
            <span class="muted">{{ entry.actor }}</span>
          </li>
        }
      </ul>
      <!-- QA C-16: the trail was read as its first fifty entries and nothing else, so a clinic with more history had the
           older part invisible from the console. -->
      <mat-paginator
        class="audit-paginator"
        [length]="auditTotal()"
        [pageSize]="auditPageSize()"
        [pageIndex]="auditPage() - 1"
        [pageSizeOptions]="[50, 100]"
        (page)="turnAudit($event)"
        [attr.aria-label]="'clinic.audit' | translate"
      />
    </section>
    }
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
  protected readonly auditTotal = signal(0);
  protected readonly auditPage = signal(1);

  // The platform's billing record for this clinic (F12.3, Dec 22, 2026). Nothing here suspends a clinic: a lapsed plan is
  // the badge and the due list, and the clinic keeps working.
  protected readonly subscription = signal<ClinicSubscription | null>(null);
  protected readonly payments = signal<SubscriptionPayment[]>([]);
  protected readonly planName = signal('');
  protected readonly amountEgp = signal<number | null>(null);
  protected readonly period = signal<'Monthly' | 'Yearly'>('Monthly');
  protected readonly renewsOn = signal('');
  protected readonly savingSubscription = signal(false);
  protected readonly paymentAmount = signal<number | null>(null);
  protected readonly paidOn = signal('');
  protected readonly method = signal<'Cash' | 'Transfer' | 'InstaPay' | 'Wallet'>('Cash');
  protected readonly reference = signal('');
  protected readonly savingPayment = signal(false);
  protected readonly methods = ['Cash', 'Transfer', 'InstaPay', 'Wallet'] as const;
  /** The trail's page size: the paginator offers 50 and 100, so the choice is a value, not a constant. */
  protected readonly auditPageSize = signal(50);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);

  /** The person being added to this clinic, and the clinic's team as the API lists it. */
  protected member = emptyMember();
  protected readonly adding = signal(false);
  protected readonly members = signal<ClinicMember[]>([]);
  protected readonly memberTotal = signal(0);
  protected readonly memberPage = signal(1);
  protected readonly memberPageSize = signal(20);
  /** Whether the team has been read at all, so an unread team is not drawn as an empty one. */
  protected readonly memberRead = signal(false);
  /**
   * The specialty of a doctor this page created. The team list carries no specialty and the answer to the add does, so
   * the row it produced can still say what the profile was created with.
   */
  private readonly createdSpecialties = signal<Record<string, string>>({});
  protected readonly specialties = signal<Specialty[]>([]);
  protected readonly specialtiesFailed = signal(false);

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
    // The id is an input, so it is not there when the component is constructed. Reading it inside an effect waits for
    // the router to set it, which is what makes the switches load at all.
    effect(() => {
      const id = this.id();
      if (id) void this.load(id);
    });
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

  /**
   * The parent switches this row needs and that are off for this clinic, named as the catalog names them. Empty when
   * the row needs nothing, when its parents are on, or when the answer does not carry a parent at all: an unknown
   * switch is not an off one, and saying "needs" about it would be a guess.
   */
  protected needsNote(feature: FeatureDefinition): string {
    const parents = NEEDS[feature.key] ?? [];
    const off = parents.filter((key) => this.valueOf(key)?.effective === false);
    return off.map((key) => this.keyName(key)).join(', ');
  }

  /**
   * The specialty of a doctor the page has just added, named from the list the picker used. The answer to the add
   * carries its id, so the row it produced can say which specialty the profile was created with.
   */
  protected specialtyName(person: ClinicMember): string | null {
    const id = this.createdSpecialties()[person.userId];
    if (!id) return null;
    return this.specialties().find((s) => s.id === id)?.name ?? null;
  }

  /** A switch's name as the catalog has it; a key the catalog no longer lists is shown as it was written. */
  protected keyName(key: string): string {
    const feature = this.catalog().find((f) => f.key === key);
    return feature ? this.featureName(feature) : key;
  }

  /**
   * What a row changed, from the details it already carries: which key, and the value before and after. A row that
   * carries no from/to (a clinic created, a password changed) has nothing to show here.
   */
  protected changeOf(entry: AuditEntry): {
    key: string | null;
    from: string;
    to: string;
    isDefault: boolean;
  } | null {
    const details = entry.details as {
      key?: string;
      from?: boolean | null;
      to?: boolean | null;
    } | null;
    if (details === null || typeof details !== 'object') return null;
    if (!('from' in details) || !('to' in details)) return null;
    // A switch put back to the platform value writes null as the new value, so the row says so in words rather than
    // leaving the reader to guess what an empty side means.
    return {
      key: details.key ?? null,
      from: valueWord(details.from),
      to: valueWord(details.to),
      isDefault: details.to === null,
    };
  }

  /**
   * The switch as the clinic's answer carries it, or null when it carries no entry for this key. Null is not "off": the
   * page says unknown instead of guessing (QA C-27).
   */
  protected valueOf(key: string): FeatureValue | null {
    return this.features()?.features[key] ?? null;
  }

  protected async setOverride(key: string, value: boolean | null): Promise<void> {
    // The page never offers a switch for a platform key, and this keeps a stray call from asking for one. A key with no
    // entry at all is not a platform key: the supervisor may still set it, and the answer that comes back says what it
    // is now.
    if (this.valueOf(key)?.platform) return;
    await this.save({ features: { [key]: value } });
  }

  protected roleLabel(person: ClinicMember): string {
    return person.role === 'Doctor' ? 'clinic.roleDoctor' : 'clinic.roleStaff';
  }

  /** A doctor needs a specialty, so the list is read the first time the form asks for one, and again if that failed. */
  protected async roleChanged(): Promise<void> {
    if (this.member.role !== 'Doctor' || this.specialties().length > 0) return;
    try {
      this.specialties.set(await firstValueFrom(this.api.specialties(this.languages.language())));
      this.specialtiesFailed.set(false);
    } catch {
      this.specialtiesFailed.set(true);
    }
  }

  /** The API refuses a member without a phone, a name and a role; a doctor also needs both profile names and a specialty. */
  protected memberComplete(): boolean {
    const m = this.member;
    const base = m.phone.trim().length > 0 && m.fullName.trim().length > 0;
    return m.role === 'Doctor'
      ? base && m.nameAr.trim().length > 0 && m.nameEn.trim().length > 0 && !!m.specialtyId
      : base;
  }

  protected async addMember(): Promise<void> {
    if (this.adding() || !this.memberComplete()) return;
    this.adding.set(true);
    const m = this.member;
    try {
      const created = await firstValueFrom(
        this.api.addTeamMember(this.id(), {
          phone: m.phone.trim(),
          fullName: m.fullName.trim(),
          role: m.role,
          nameAr: m.role === 'Doctor' ? m.nameAr.trim() : null,
          nameEn: m.role === 'Doctor' ? m.nameEn.trim() : null,
          specialtyId: m.role === 'Doctor' ? m.specialtyId : null,
          isAdmin: m.isAdmin,
        }),
      );
      this.member = emptyMember();
      this.toast.success('clinic.memberAdded');
      if (created.specialtyId) {
        this.createdSpecialties.update((map) => ({ ...map, [created.id]: created.specialtyId! }));
      }
      // The team is the API's list, so it is read again rather than patched by hand. The API lists a clinic's team
      // oldest first, so the person just added is on the last page (QA C-25).
      this.memberPage.set(
        Math.max(1, Math.ceil((this.memberTotal() + 1) / this.memberPageSize())),
      );
      await this.loadMembers();
      // The backend writes the addition into the clinic's audit trail, and this page shows that trail: without this it
      // kept the copy it read when the page opened (QA C-13).
      await this.loadAudit();
    } catch (error) {
      // PHONE_IN_USE and the validation messages name the problem; the toast shows it.
      this.toast.error(error);
    } finally {
      this.adding.set(false);
    }
  }

  /**
   * Grant or revoke the clinic-admin flag on one membership. The flag lives on the membership, not on the person, so the
   * clinic this page is showing is always named on the call: a person who belongs to two clinics cannot have the flag
   * moved in the one nobody is looking at (QA C-24).
   *
   * The call is quiet at the interceptor (QA C-25) so a refusal is not said twice: it is said once, here, with the
   * reason the API gave, and the box the supervisor ticked is put back to what the server still holds. A success is
   * said out loud like every other change on this page: the flag is the clinic's money permission.
   */
  protected async setAdmin(person: ClinicMember, change: MatCheckboxChange): Promise<void> {
    try {
      const updated = await firstValueFrom(
        this.api.setMemberAdmin(person.userId, change.checked, this.id()),
      );
      const isAdmin = updated.isAdmin ?? change.checked;
      this.members.update((list) =>
        list.map((row) => (row.userId === updated.id ? { ...row, isClinicAdmin: isAdmin } : row)),
      );
      change.source.checked = isAdmin;
      this.toast.success('clinic.memberAdminChanged');
      // The flag is the clinic's money permission, so the backend writes the change into the clinic's trail and this
      // page shows that trail.
      await this.loadAudit();
    } catch (error) {
      // The list tracks the person, so this same box is reused and the model alone would leave it ticked after a
      // refusal: the box itself is put back to the value the server still holds.
      change.source.checked = person.isClinicAdmin;
      this.toast.error(error);
    }
  }

  private async save(update: Parameters<ConsoleApi['updateFeatures']>[1]): Promise<void> {
    try {
      const updated = await firstValueFrom(this.api.updateFeatures(this.id(), update));
      this.features.set(updated);
      this.toast.success('common.saved');
      await this.loadAudit();
    } catch (error) {
      this.toast.error(error);
    }
  }

  /** The page of the trail the page is showing: what a switch change re-reads, and what the paginator moves. */
  private async loadAudit(): Promise<void> {
    try {
      const page = await firstValueFrom(
        this.api.audit(this.id(), this.auditPage(), this.auditPageSize()),
      );
      this.audit.set(page.items);
      this.auditTotal.set(page.totalCount);
    } catch (error) {
      // These reads are quiet at the interceptor (QA C-22), so a page turn that fails has to be said here: without
      // this, a failed turn looked like an empty page and the rejection went nowhere.
      if (errorCode(error) !== 'NOT_FOUND') {
        this.toast.error(error);
      }
    }
  }

  /** The page of the team the page is showing: what the paginator moves, and what an add re-reads. */
  private async loadMembers(): Promise<void> {
    try {
      const page = await firstValueFrom(
        this.api.clinicMembers(this.id(), this.memberPage(), this.memberPageSize()),
      );
      this.members.set(page.items);
      this.memberTotal.set(page.totalCount);
    } catch (error) {
      // Quiet at the interceptor like the other reads here (QA C-22), so a failed read is said here, once.
      if (errorCode(error) !== 'NOT_FOUND') {
        this.toast.error(error);
      }
    } finally {
      this.memberRead.set(true);
    }
  }

  protected turnMembers(event: PageEvent): void {
    // The size the supervisor picked is the size that is asked for: the paginator's row count is a choice, not
    // decoration.
    this.memberPageSize.set(event.pageSize);
    this.memberPage.set(event.pageIndex + 1);
    void this.loadMembers();
  }

  protected turnAudit(event: PageEvent): void {
    // QA C-26: the size the supervisor picked is the size that is asked for. It was a constant, so choosing 100 per
    // page asked for 50 and the paginator claimed a hundred rows a page.
    this.auditPageSize.set(event.pageSize);
    this.auditPage.set(event.pageIndex + 1);
    void this.loadAudit();
  }

  private async load(id: string): Promise<void> {
    // An id that cannot be a clinic id is not worth asking the server about. The API answers 400 for it rather than 404,
    // so the page reported a validation error on a URL that simply does not name a clinic (QA C-23). Say it once, here.
    if (!isClinicId(id)) {
      this.notFound.set(true);
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    // One load is one situation. With the backend down every read here fails at once, and the supervisor needs one
    // sentence about it, not one per read (QA C-22).
    let reported = false;
    const report = (error: unknown): void => {
      if (reported) return;
      reported = true;
      this.toast.error(error);
    };
    try {
      // The catalog and this clinic's switches are what the page is for: without them there is nothing to show.
      const [catalog, features] = await Promise.all([
        firstValueFrom(this.api.catalog()),
        firstValueFrom(this.api.features(id)),
      ]);
      this.catalog.set(catalog);
      this.features.set(features);
    } catch (error) {
      // QA C-22: an id that is not a clinic made this switches call answer 404, and the page then said the same thing
      // twice, once in this toast and once in the not-found block below. One condition gets one message.
      if (errorCode(error) === 'NOT_FOUND') {
        this.notFound.set(true);
      } else {
        report(error);
      }
    } finally {
      this.loading.set(false);
    }

    // The plan is the platform's billing record, not the clinic's settings: it is read on its own, so a slow or failed
    // answer there never holds up the switches, the team or the trail. It reports through the same closure, so a
    // backend that is down still gets one sentence and not two.
    void this.loadSubscription(id, report);

    // The team, the audit trail and the clinic's own row are secondary: one failing must not blank the switches.
    const [audit, clinic, team] = await Promise.allSettled([
      firstValueFrom(this.api.audit(id, 1)),
      firstValueFrom(this.api.clinic(id)),
      firstValueFrom(this.api.clinicMembers(id, this.memberPage(), this.memberPageSize())),
    ]);
    if (audit.status === 'fulfilled') {
      this.audit.set(audit.value.items);
      this.auditTotal.set(audit.value.totalCount);
    } else if (errorCode(audit.reason) !== 'NOT_FOUND') {
      // These reads opt out of the global toast (QA C-22), so the page is what reports them: once, and never for a
      // clinic that does not exist, which the block below already says.
      report(audit.reason);
    }
    if (clinic.status === 'fulfilled') {
      this.clinic.set(clinic.value);
    } else if (errorCode(clinic.reason) === 'NOT_FOUND') {
      // The id in the URL is not a clinic: say so instead of drawing an empty page (QA C-18).
      this.notFound.set(true);
    } else {
      report(clinic.reason);
    }
    if (team.status === 'fulfilled') {
      this.members.set(team.value.items);
      this.memberTotal.set(team.value.totalCount);
      this.memberRead.set(true);
    } else if (errorCode(team.reason) !== 'NOT_FOUND') {
      // A clinic that does not exist is said by the block above; anything else is said here, once for the page.
      report(team.reason);
    }
  }

  /** The clinic's plan, read on its own. A clinic that does not exist is said by the block that already says it. */
  private async loadSubscription(id: string, report: (error: unknown) => void): Promise<void> {
    try {
      this.applySubscription(await firstValueFrom(this.api.subscription(id)));
    } catch (error) {
      if (errorCode(error) !== 'NOT_FOUND') {
        report(error);
      }
    }
  }

  /** The plan as the console last read it, with the form filled from it so a save sends only what changed. */
  private applySubscription(sub: ClinicSubscription | null): void {
    this.subscription.set(sub);
    if (sub) {
      this.planName.set(sub.planName);
      this.amountEgp.set(sub.amountEgp);
      this.period.set(sub.period);
      this.renewsOn.set(sub.renewsOn);
      void this.loadPayments(sub.clinicId);
    }
  }

  private async loadPayments(clinicId: string): Promise<void> {
    try {
      this.payments.set(await firstValueFrom(this.api.subscriptionPayments(clinicId)));
    } catch {
      // The history is secondary: a failed read leaves the table empty rather than blanking the plan.
      this.payments.set([]);
    }
  }

  /** Saves the plan, the amount, the period and the renewal date. Nothing here changes the clinic's status. */
  protected async saveSubscription(): Promise<void> {
    if (this.savingSubscription()) return;
    const planName = this.planName().trim();
    if (!planName) {
      this.toast.error('subscription.planRequired');
      return;
    }

    this.savingSubscription.set(true);
    try {
      const updated = await firstValueFrom(
        this.api.setSubscription(this.id(), {
          planName,
          amountEgp: this.amountEgp(),
          period: this.period(),
          renewsOn: this.renewsOn() || null,
        }),
      );
      this.applySubscription(updated);
      this.toast.success('subscription.saved');
    } catch (error) {
      this.toast.error(error);
    } finally {
      this.savingSubscription.set(false);
    }
  }

  /** Cancels the plan, or puts it back. A cancelled plan is not due and takes no payment; the clinic is untouched. */
  protected async toggleCancelled(): Promise<void> {
    const sub = this.subscription();
    if (!sub || this.savingSubscription()) return;
    this.savingSubscription.set(true);
    try {
      const updated = await firstValueFrom(
        this.api.setSubscription(this.id(), { cancelled: sub.status !== 'Cancelled' }),
      );
      this.applySubscription(updated);
      this.toast.success(updated.status === 'Cancelled' ? 'subscription.cancelled' : 'subscription.reopened');
    } catch (error) {
      this.toast.error(error);
    } finally {
      this.savingSubscription.set(false);
    }
  }

  /** Records money taken for the plan. The API moves the renewal one period forward from the day already due. */
  protected async recordPayment(): Promise<void> {
    const amount = this.paymentAmount();
    if (this.savingPayment() || !amount || amount <= 0) {
      this.toast.error('subscription.amountRequired');
      return;
    }

    this.savingPayment.set(true);
    try {
      const updated = await firstValueFrom(
        this.api.recordSubscriptionPayment(this.id(), {
          amountEgp: amount,
          paidOn: this.paidOn() || null,
          method: this.method(),
          reference: this.reference().trim() || null,
        }),
      );
      this.applySubscription(updated);
      this.paymentAmount.set(null);
      this.reference.set('');
      this.toast.success('subscription.paymentRecorded');
    } catch (error) {
      this.toast.error(error);
    } finally {
      this.savingPayment.set(false);
    }
  }

  /** Two decimals, the way every money figure on this console is printed. */
  protected money(value: number): string {
    return (Math.round((value + Number.EPSILON) * 100) / 100).toFixed(2);
  }
}

/** A clinic id is a GUID: anything else is a link that cannot name a clinic. */
function isClinicId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

// No value at all means the clinic had no override and the platform default answered.
function valueWord(value: boolean | null | undefined): string {
  if (value === null || value === undefined) return 'clinic.defaultValue';
  return value ? 'clinic.on' : 'clinic.off';
}

function emptyMember(): {
  phone: string;
  fullName: string;
  role: 'ClinicStaff' | 'Doctor';
  nameAr: string;
  nameEn: string;
  specialtyId: string | null;
  isAdmin: boolean;
} {
  return {
    phone: '',
    fullName: '',
    role: 'ClinicStaff',
    nameAr: '',
    nameEn: '',
    specialtyId: null,
    isAdmin: false,
  };
}
